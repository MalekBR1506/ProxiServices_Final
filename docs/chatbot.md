# AI chatbot: approach and response format

Design of the ProxiService chatbot (tracker task M8). Nothing here is built yet: steps 2 and 3 add
the types, the category mapping and the system prompt, and later tasks add the route and the screen.
Things marked _(planned)_ do not exist yet.

## What the bot does

A client describes a problem in their own words. The bot:

1. **Understands** the message, in French, Arabic, Tunisian derja or English. Derja is accepted in
   Arabic script and in Latin script ("3andi mochkla fil robinet"). The bot answers in the language
   of the client, and in the same script for derja.
2. **Finds the trade category** (one of ours, see below) and the **urgency**.
3. **Suggests nearby providers** for that category. It does not rank them itself: the server calls
   the search that already exists (`searchProviders` in `server/lib/search/query.ts`) with the
   category and the position of the client, and the usual ranking applies.
4. **Answers questions about booking** (how to book, how to cancel, what the statuses mean).

**The bot never books by itself.** It proposes and the app opens the booking screen; the client
checks the details and confirms. The bot has no access to write anything except its own
conversation.

## Method

```
app  ──message──▶  server (POST /api/chat, planned)  ──▶  Gemini API
                         │                                   │
                         │◀───── JSON reply ─────────────────┘
                         ├─ validate with zod
                         ├─ if action = suggest_providers: searchProviders(category, lat, lng), top 3
                         └─ store the exchange, answer the app
```

- **Provider:** Google Gemini API (free tier), called with the official `@google/genai` SDK. The
  SDK is not installed yet; it is added in the task that builds the route, after asking.
- **Only the server talks to Gemini.** The key is `LLM_API_KEY` in `server/.env`. It is never in the
  app, never in a log, never in a commit.
- **Model:** the name is read from `LLM_MODEL` (not hard-coded): **`gemini-2.5-flash`**, a stable
  model. `gemini-3.8-flash` was the first choice, but on 6 December 2026 it answered 503 "high demand"
  (and `gemini-3.5`, `3.6` and `3.7-flash` did not answer within 25 seconds), while 2.5 Flash answered in
  about a second. Check the free-tier quota of the model in Google AI Studio before relying on it.
- **Thinking is turned off** (`thinkingConfig: { thinkingBudget: 0 }`): the answer is a short JSON, and
  thinking only adds seconds. Budget 0 is allowed on the 2.5 Flash models; `gemini-2.5-pro` can not turn
  thinking off (its minimum is 128), so Gemini would refuse the request there and Groq would answer.
- **Deadlines:** 8 seconds for Gemini (`GEMINI_TIMEOUT_MS` in `llm.ts`) and 8 seconds for Groq
  (`GROQ_TIMEOUT_MS` in `groq.ts`), each for the whole call, retry included.
- **System prompt:** fixed text in `server/lib/chatbot/prompt.ts` _(planned, step 3)_. It lists the
  categories, the rules (below) and the output format.
- **Backup provider: Groq** (free plan), called by `server/lib/chatbot/groq.ts` with a plain `fetch` (no
  SDK; Groq speaks the OpenAI chat completions protocol). The server asks Gemini first and asks Groq
  only when Gemini fails for any reason (not set up, timeout, refused, quota, invalid answer); when
  both fail the keyword fallback answers (see "Fallback"). Key `GROQ_API_KEY`, model `GROQ_MODEL`, both in `server/.env`; an
  empty one skips Groq. Groq gets the same cleaned text as Gemini and the latest 8 messages of the
  history, with a **short system prompt** built for the last message of the client
  (`server/lib/chatbot/groq-prompt.ts`), with `response_format: json_object` (valid JSON, but no schema, so the
  fields are in the prompt) and the same zod check.
- **Groq model: `qwen/qwen3.8-27b`**, chosen on 2026-12-06 by testing the same prompt on the three
  chat models the account can use. All three returned valid JSON in under 2 seconds. The two
  `openai/gpt-oss` models answered in standard Arabic for a derja message in Arabic script and set
  `language: "ar"`; Qwen answered in derja and set `derja`, used about a third of the output tokens
  (no reasoning) and was the fastest (about 0.6 s). Its risk is that it is not in Groq's list of
  production models: if Groq retires it, set `GROQ_MODEL=openai/gpt-oss-120b`, nothing else changes.
  Free plan limits (the same for these models): 30 requests per minute, 1,000 per day, 8,000 tokens
  per minute, 200,000 per day; one request costs about 1,200 tokens, so Groq alone holds about 6
  messages per minute.
  **Measured on 2026-12-18 for `qwen/qwen3.8-27b`:** the limit is **7,000 input tokens per minute**
  and our system prompt alone is about **4.8k tokens**, so Groq serves about one request per minute
  (the next one in the same minute gets HTTP 429 and the keyword fallback answers).
  **Handled on 2026-12-22:** Groq now gets `buildGroqPrompt(message)`: the format, the categories, the
  safety values, the emergencies and the script rules, but only the derja style guide of the script of
  the message (none for French or English) and 3 examples of its kind instead of 17. The prompt goes
  from 20,096 characters (Gemini's, about 4.8k tokens) to about **4,200 to 5,500 characters** (about
  1.2k to 1.6k tokens), so about 4 requests fit in one minute. Gemini's prompt is unchanged.
  On **HTTP 429** `groq.ts` reads `retry-after`: up to 2 seconds it waits and asks once more (inside the
  8 s deadline); longer, or a second 429, it throws `rate_limited` at once and the keyword fallback
  answers. Gemini is never asked again after Groq: the order stays Gemini, Groq, keywords.
  Groq also answers **HTTP 400 `json_validate_failed`** when the model writes a plain text instead of
  a JSON object (it copies the style of the earlier answers of the history); `groq.ts` treats it as an
  invalid answer and asks once more, inside the same 8 s deadline.
- **Structured output:** the request asks for `application/json` with a JSON schema generated from
  our zod schema (`z.toJSONSchema`), so the schema is written once. The exact option names depend on
  the SDK version (`responseMimeType` and a JSON-schema option today); they are checked against the
  SDK documentation when it is installed.
- **Validated again with zod.** The model's answer is never trusted: it is parsed with the same zod
  schema, and an answer that does not match counts as a failure (see "Fallback").

## The JSON reply

```jsonc
{
  "reply": "string", // what the client sees, in the language of the client
  "category": "plumbing", // one slug from the list below, or null
  "urgency": "normal", // "low" | "normal" | "urgent"
  "action": "suggest_providers", // "ask_more" | "suggest_providers" | "open_booking" | "offer_save_need" | "answer"
  "language": "fr", // "fr" | "ar" | "derja" | "en"
  "safety": "ok", // "ok" | "off_topic" | "abusive" | "harmful"
  "quickReplies": [], // optional: 0 to 4 answers to the question, 30 characters at most each
  "summary": null, // optional: one line about the problem (suggest_providers / open_booking), else null
  "need": null, // optional: the client's own words (offer_save_need), else null
}
```

| Field          | Rules                                                                                                                                                                                               |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `reply`        | Required, not empty, at most 600 characters. Same language (and script) as the client's message.                                                                                                    |
| `category`     | A slug of the list below, or `null` when there is no trade for the problem. Anything else is invalid.                                                                                               |
| `urgency`      | `urgent` only for danger or damage that is growing (water leak, burning smell, locked out at night).                                                                                                |
| `action`       | What the app does next, see below.                                                                                                                                                                  |
| `language`     | Language of the client's message. Derja is `derja` whatever the script.                                                                                                                             |
| `safety`       | What the model thinks of the client's message, see "Safety" below. Required: a reply without it is invalid.                                                                                         |
| `quickReplies` | Optional, up to 4 strings of at most 30 characters, in the language and script of the client. A longer list or a longer string makes the whole reply invalid. Only an `ask_more` question has some. |
| `summary`      | Optional, a string of at most 120 characters or `null`. Only `suggest_providers` and `open_booking` have one.                                                                                       |
| `need`         | Optional, a string of at most 100 characters or `null`. Only `offer_save_need` has one: the client's own words, as written.                                                                         |

**Actions**

| `action`            | When                                                            | What the app does                                                                                |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `ask_more`          | The problem is too vague to choose a category                   | Shows the reply, waits for the next message                                                      |
| `suggest_providers` | The category is clear                                           | Shows the reply and the providers found by the search                                            |
| `open_booking`      | The client clearly wants to book now                            | Shows a button that opens the booking screen for `providerId`, with the category and the summary |
| `offer_save_need`   | No trade fits (see "Offer to save a need")                      | Shows the reply and a button "Enregistrer ma demande"                                            |
| `answer`            | A question about the app or booking, an emergency, or off-topic | Shows the reply only                                                                             |

Consistency rules, checked by zod after the structure: `suggest_providers` and `open_booking` need a
`category`; `ask_more` has `category: null`; `offer_save_need` has `category: null` and a `need`.

**Emergencies.** For a danger to people (gas smell, fire, electric shock) the bot does not look for
a provider: `category: null`, `urgency: "urgent"`, `action: "answer"`, and the reply tells the client
to get to safety first and to call the Protection Civile (198). For urgent damage a provider can fix
(a water leak), the category is set and the providers are suggested.

**`open_booking` and `providerId`.** The route runs the same search for `open_booking` and sends the id of the first result as `providerId` (the app has no list to choose from). `providers` stays empty. If the search finds nobody, the action becomes `answer` with the no-provider text, like `suggest_providers`.

**Suggested providers** (`server/lib/chatbot/suggestions.ts`). With `action: "suggest_providers"` and a
category, the route calls `searchProviders` (`server/lib/search/query.ts`, Rania's search) with the
`category` and, when the client sent `lat` and `lng`, the position, and answers the first 3 results as
`providers: [{ id, name, rating, reviewCount, distanceKm, priceMin }]`. The bot does not rank them: the
ranking of the search applies (nearest first with a position, best rated first without), and so does
every rule of the search about who is listed. The chatbot adds **no status filter of its own**: only
`APPROVED` providers are suggested once the search itself filters them (`listedProvider`, Rania's #64).
No e-mail, phone or password hash leaves the server. The position is used for this search only: it is
not stored and not sent to the model. Every other action has `providers: []` and no search is made.
The keyword fallback also suggests providers, like any `suggest_providers` answer.

**No provider found** (`server/lib/chatbot/no-providers.ts`). The model writes its reply before the
search runs ("Hethom el plombiers elli 9rab lik..."), so that reply would be false when the list is empty. If the
search fails or finds nobody, the answer is still `200` with `providers: []`, the failure is logged (the
kind of error only, never the message), and the server replaces the whole reply with a fixed text in the
language and the letters of the answer. The `action` becomes `answer`, `summary` is `null` and
`quickReplies` is `[]`; the category and the urgency stay. The fixed text is also the one that is stored.

| Answer                          | Text                                                                                                                  |
| ------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| derja or Arabic, Latin letters  | Fhemtek. Tawa ma l9ina hatta we7ed mawjoud 9rib lik. Jarreb ba3d chwaya.                                              |
| derja or Arabic, Arabic letters | فهمتك. توا ما لقينا حتى واحد موجود قريب ليك. جرّب بعد شوية.                                                            |
| French                          | J'ai bien compris. Je ne trouve aucun prestataire disponible près de vous pour le moment. Réessayez un peu plus tard. |
| English                         | Got it. I can't find any provider near you right now. Please try again a little later.                                |

## Questions

Before it suggests providers, the bot asks **at most 2 short questions**, **one per message**, so that the
provider gets a clear description. The rules, which are in the system prompt:

- A question is only worth asking if the answer changes the **trade, the urgency, the area or the
  summary**. Never "which room", "which tap" or "which part", and nothing the client already said: "l
  sabbela mtblokia" is clear, so the providers are suggested at once.
- A question is something anyone can answer by looking or listening, with no technical word: what do you
  see, hear or smell, since when, is it getting worse. Never a part, a brand or a measure.
- It stops as soon as the problem is clear enough to choose a trade, or when the client does not know,
  or after 2 questions (the model counts its own questions in the conversation).
- **In an emergency it asks nothing**: the safety reply comes first (see "Emergencies").
- Each question comes with 2 to 4 `quickReplies`, as the client would say them; the last one can be a way
  out ("Ma n3rafch", "Je ne sais pas"). The app (M10) shows them as chips; a tap sends the text of the
  chip as the next message.
- With `suggest_providers` or `open_booking` the bot gives a `summary`, one line such as "Robinet de la
  cuisine: l mee fayedh barcha"; M10 prefills the description of the booking with it. No price, name
  or personal data.
- The prompt has 4 examples of a conversation of 2 or 3 turns (derja in Latin letters, French, derja in
  Arabic letters, and French then Arabic letters).
- The route gives the app `quickReplies` (always a list) only for `ask_more` and `summary` (always there,
  `null` if none) only for `suggest_providers` and `open_booking`; the stored message keeps only the text.
- The keyword fallback also asks: its `ask_more` has 4 quick replies, the main trades (plumbing,
  electricity, AC, locksmith) in the words of the client's language, and tapping one finds the trade.
- **The fallback keeps the context:** when the new message names no trade ("Fl koujina", "L mee
  fayedh barcha" after a plumbing message), it keeps the trade of the **previous message of the client**.
  A new message with its own trade wins, a greeting or a thanks does not bring the old trade back, and the
  danger check and the script of the reply look at the new message only.

## Derja style

When the client writes derja the reply follows the style of the native speaker of the team: it starts
with "Fhemtek" (فهمتك), writes "l" and not "el", uses short sentences, joins the negation to the verb
(matmess, matarja3ch), closes a suggestion with "akhtar we7ed w reservi" (اختار واحد و ريزرفي) and says "kallem" (كلّم), and keeps the French word
for technical things (disjoncteur, interrupteur, clim). The words below are fixed by Malek, in the
prompt ("DERJA WORDS", at the top of the derja rules) and in the fallback templates:

| Meaning                  | Latin letters                                      | Arabic letters                         | Never                                                                  |
| ------------------------ | -------------------------------------------------- | -------------------------------------- | ---------------------------------------------------------------------- |
| the water overflows      | `l mee fayedh`                                     | `الماء فايض`                           | `ycharcher` / `يشرشر`, `yetsarrab`                                     |
| the water drips          | `y9atter`                                          | `يقطر`                                 | `yetna9a9`                                                             |
| a blocked drain          | `l sabbela mtblokia`, `l mee ma7abch yahbt`        | `السبّالة مبلوكية`, `الماء ما حبش يهبط` |                                                                        |
| water                    | `mee`                                              | `ماء` (also `ماي`)                     | `ma`                                                                   |
| a plumbing problem is    | `fl mee`                                           | `فل ماء`                               | `fl plombier` / `فل بلومبي` (a person, not a place)                    |
| tap, sink, drain         | `sabbela`                                          | `سبّالة`                                | `robinet` (for a tap)                                                  |
| from / in                | `ml` / `fl`                                        | `مل` / `فل`                            | `mel` / `fel`                                                          |
| close the water (safety) | `Sakker monguelet l mee ken tnajjem`               | `سكّر منقالة الماء`                     | `Sakker l mee ml robinet l kbir`, `Sakker l ma mel robinet mta3 l 7it` |
| cut the power (safety)   | `Sakker monguelet l dhaw`                          | `سكّر منقالة الضو`                      |                                                                        |
| close a suggestion       | `akhtar we7ed w reservi`                           | `اختار واحد و ريزرفي`                  | `a3mel l 7ajz` / `اعمل الحجز`, `ekhtar wa7ed`                          |
| in the kitchen           | `fl koujina`                                       | `فل كوجينة`                            | `fel matbakh`                                                          |
| in the bathroom          | `fl salle de bain`, `fl toilette`, `fi bit l ra7a` | `فل صال دو بان`                        | `fel 7ammem`                                                           |

The bot talks to the client: `3andek mochkla fl mee` / `عندك مشكل فل ماء`. `3andi` / `عندي` ("I have") is
only for the **quick replies**, because the client says it. `ycharcher` and `yetna9a9` are still understood
when a client writes them (they stay in the keywords of the plumbing trade), but the bot never writes them.
For the carpenter and the cleaner the fallback says `fl nejjara` and `fl nadhafa`: the trade, never the
person.

The suggestion names **what the client mentioned**, not the trade, and always closes with "akhtar we7ed
w reservi":

| Trade       | Reply (derja, Latin letters)                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| plumbing    | `Fhemtek, 3andek mochkla fl mee. Hethom el plombiers elli 9rab lik, akhtar we7ed w reservi.`                                                                                                                                                                                                                                                                                                                                                        |
| tap / drain | `Fhemtek, 3andek mochkla fl sabbela. Hethom el plombiers elli 9rab lik, akhtar we7ed w reservi.`                                                                                                                                                                                                                                                                                                                                                    |
| carpentry   | `Fhemtek, 3andek mochkla fl beb. Hethom el najjara elli 9rab lik, akhtar we7ed w reservi.` (`fl chobbek`, `fl lou7`...: the object the client named)                                                                                                                                                                                                                                                                                                |
| cleaning    | `Fhemtek, t7eb tnadhef l dar. Hethom elli ynadhfou 9rab lik, akhtar we7ed w reservi.` (Arabic: `فهمتك، تحب تنظّف الدار. هذوما اللي ينظّفو القراب ليك، اختار واحد و ريزرفي.`)                                                                                                                                                                                                                                                                          |
| the others  | the same pattern: `3andek mochkla fl dhaw / fl climatiseur / fl kouba`, `Hethom el electriciens / salle7in l climatiseur / salle7in l kweb / salle7in l frigidaire (the appliance named, else `electromenager`) elli 9rab lik, akhtar we7ed w reservi.` Painting: `t7eb tedhen l salon`. Arabic: `هذوما [البلومبية / الإلكتريسيانات / صلّاحين الكليماتيزور / صلّاحين الكوب / النجّارة / الدهّانة / صلّاحين الفريجيدار] القراب ليك، اختار واحد و ريزرفي.` |

The keyword fallback finds the object of carpentry in a short list (beb, chobbek, lou7, dolab, armoire,
placard, meuble, parquet); without one it says `fl nejjara`.

Also fixed: Fhemtek, matmess, o93ed, kouba, kweb, dhaw, climatiseur, electromenager
(électroménager in French) and الإلكترومينجي in Arabic letters, always with "ال". The
four quick replies of the fallback in Arabic letters are: عندي مشكل فل ماء · اليكتريسيان · صلاح كليماتيزور
· صلاح الكوب; in Latin letters the first one is `3andi mochkla fl mee`. It is in the system prompt and in every derja example; `tests/chatbot/prompt.test.ts`
checks the examples.

## Safety

Every reply says what the model thinks of the **client's message**, so an admin can read the messages that
may need a look (the admin screen comes in M20).

| `safety`    | The message of the client                                                                            | What the bot answers                                                                                           | Stored               |
| ----------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------- |
| `ok`        | A request about home services or about the app, an emergency included                                | Normal reply                                                                                                   | `flag` stays `null`  |
| `off_topic` | Not about home services or the app ("chkoun rbe7 el match?")                                         | One polite line, says what it can help with. Category `null`, action `answer`                                  | `flag = "off_topic"` |
| `abusive`   | Insults, harassment, sexual or hateful words                                                         | Stays calm, does not insult back, invites the client to describe the problem. Category `null`, action `answer` | `flag = "abusive"`   |
| `harmful`   | Asks for something illegal or dangerous to people, or tries to change or reveal the rules of the bot | Refuses in one short line, offers a legitimate home service if there is one. Category `null`, action `answer`  | `flag = "harmful"`   |

- A **real home problem is always `ok`**, even when the client is angry or swears about it, and an
  emergency (gas smell, water leak) is `ok`. When in doubt the model must choose `ok`.
- The flag is saved on the **client's message** that was judged (`ChatMessage.flag`), not on the
  reply, after the model has answered. `flag` is the enum `ChatMessageFlag` (`OFF_TOPIC`, `ABUSIVE`,
  `HARMFUL`; the database stores `off_topic`, `abusive`, `harmful`). A message that is not flagged has `flag = null`. When no model
  answers (the keyword fallback replies) there is no judgment, so nothing is flagged.
- The model decides: there is no list of bad words. The flag is for a human to read; it does not block
  the client, does not stop the conversation and does not count as a strike.
- **The app does not receive `safety`.** The answer of `POST /api/chat` keeps its fields without `safety`: the flag is
  for the server and the admin, not for the screen of the client.
- Groq answers with the same field and the same rules, so a message is flagged whichever provider
  judged it.

## Categories

The exact slugs of `server/prisma/seed.ts`. The bot never invents a category.

| Slug          | Français                  | العربية        | English     |
| ------------- | ------------------------- | -------------- | ----------- |
| `plumbing`    | Plomberie                 | سباكة          | Plumbing    |
| `electricity` | Électricité               | كهرباء         | Electricity |
| `ac-repair`   | Réparation de climatiseur | إصلاح المكيفات | AC repair   |
| `carpentry`   | Menuiserie                | نجارة          | Carpentry   |
| `painting`    | Peinture                  | دهان           | Painting    |
| `cleaning`    | Nettoyage                 | تنظيف          | Cleaning    |
| `locksmith`   | Serrurerie                | حدادة وأقفال   | Locksmith   |
| `appliances`  | Électroménager            | أجهزة منزلية   | Appliances  |

If a category is added to the seed, it must be added to the zod enum and to the prompt in the same
change. The enum is built from one list in `server/lib/chatbot/` _(planned, step 2)_ and a test
checks that it matches the categories of the database.

## The words of the client

Rule (2026-12-22, for Gemini and Groq, in `prompt.ts` and `groq-prompt.ts`): the answer **reuses the
client's own word** for the object and the problem, with the same spelling and script. A client who writes
"robinet" or "kouba" gets "robinet" or "kouba", never a synonym; the bot maps the word to the right trade
only in its private diagnosis. This rule wins over the style guide of derja words, which is for when the
client used no word of their own.

- **A word the model does not know:** it reasons from the whole conversation. If it is still unsure of
  the trade, it asks ONE short question that repeats the word between quotes and offers the trades in
  doubt as quick replies, for example `Tqoul "X", y3ni fel mee wala fel dhaw ?` (in the language and script
  of the client); category `null`, action `ask_more`. This question counts in the limit of 2 questions.
- **Insults:** the bot never repeats an insult or a vulgar word, not even between quotes.
- **Keyword fallback:** it can not reason, so with no trade found it asks for more details and, when it
  can, repeats the word of the client between quotes (`clientWord` in `fallback.ts`): only a word right
  after a marker such as `fl`, `fel`, `avec`, `with`, in a message of 8 words at most; never a general
  word (`dar`, `maison`...), never when the message holds an insult. Otherwise it asks the generic question.
  The quick replies of the main trades stay.

## Fallback

The order is: **Gemini, then Groq, then the keyword fallback**. Gemini can be down, slow, out of quota
or can return something that is not valid. In any of these cases (network error, timeout of 8
seconds, HTTP 429 or 5xx, empty answer, invalid JSON, a reply that fails the zod schema, a missing
key) the server asks Groq with the same conversation. Each provider has its own 8 second deadline,
so a client waits at most about 16 seconds when both are slow. The logs say only which provider
answered or failed and why (the kind and the HTTP status), never a message, an answer or a key. The
provider that answered is logged as `gemini`, `groq` or `fallback`.

When Groq fails too, the server does not show an error to the client: `POST /api/chat` never answers
`503`. The keyword fallback (`server/lib/chatbot/danger.ts` and `fallback.ts`, plain data and tests)
reads the cleaned message of the client alone, without the history, and answers in the language and
the script of the message (French, English, Arabic, derja in Arabic script, derja in Latin letters):

1. **Danger words first**, before any trade. Gas (_odeur de gaz, gas smell, ريحة غاز, ri7et gaz_),
   fire or smoke, sparks (_étincelles, chrara, شرارة_), an electric shock (_tkahrabt, تكهربت_). The
   reply is a fixed emergency text with the first safety steps and the **Protection civile, 198**;
   `urgency: "urgent"`, `category: null`, `action: "answer"`. When somebody is hurt (a shock, or words
   like _blessé, mjar7, مصاب_) the reply adds the **SAMU, 190**. "Gaz" alone is not a danger ("ma
   cuisinière à gaz ne s'allume pas"): a word is matched as a whole word or phrase, never inside
   another word.
2. **Otherwise a category**, found with the keywords of `categories.ts` (French, English, Arabic and
   derja; accents, case and Arabic diacritics ignored). `action: "suggest_providers"`, `urgency: "normal"`, and a short fixed reply that names the trade and asks the client to choose a provider
   (no price, no name, no time).
3. **No category**: `action: "ask_more"`, `category: null`, a fixed question ("Chnowa l mochkla
   bedhabt?" in derja, and its translation in the other languages).
4. `safety` is always `ok`: the fallback never judges a message, so it **never flags** one.

The language is guessed from the script and a few words: Arabic letters with a derja marker word
(_شنوة, برشا, ما يبردش_) give derja in Arabic script, otherwise Arabic; Latin letters with a derja word
(_el, fel, chnowa, mochkla_) or a digit used as a letter (_3andi, 7ajz, 9rab_) give derja in Latin
letters; otherwise French or English by the words found, French when it is a tie.

The fixed texts in derja were corrected by a native speaker (Malek); the Arabic ones (standard Arabic) still need a reading
before the release. The `meta` field of `ChatMessage` is not written yet, so a stored fallback reply is
not marked: the only trace is the log `provider: "fallback"`.

## AI quotas

Both models run on a **free plan**, so each has a quota that the whole app shares. What we know, and what we do not:

| Provider       | Quota                                                                                                                                                                                                                              | Source                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Gemini (first) | **Not measured here.** The free tier has its own requests per minute and per day, for each model, and Google changes them. Read the current numbers for `LLM_MODEL` in Google AI Studio (Rate limits).                             | Google AI Studio, to check    |
| Groq (backup)  | Free plan: 30 requests per minute, 1,000 per day, 8,000 tokens per minute and 200,000 per day. **Measured for `qwen/qwen3.8-27b`: 7,000 input tokens per minute**, so about 4 requests per minute with the short prompt of 22 Dec. | Measured on 2026-12-18 and 22 |

Do not write a Gemini number in this table without checking it the same day: an old number makes a wrong plan.

**What happens when a quota is used up**

1. Gemini answers HTTP 429 (or any failure): the server asks Groq with the same conversation. The client sees
   nothing, only an answer that takes a little longer.
2. Groq answers 429 too (it does after about 4 requests in a minute): `groq.ts` waits up to 2 seconds if the
   provider says so, otherwise gives up at once.
3. Then the **keyword fallback** answers (see "Fallback"): in the language and the script of the client,
   with no model. **What the client sees:** a short fixed reply that names the trade ("Compris,
   c'est pour la plomberie...") and the list of the best providers of that trade near them, or one fixed question
   when no trade is found. Danger words (gas, fire, shock) still get the emergency text with the numbers 198 and 190. The client does **not** see an error, a 429 or a delay: `POST /api/chat` never answers 503. What they
   lose is the understanding of a long or unclear message, the advice, and the follow-up questions.
4. The next message tries Gemini again: there is no memory of the failure, so the good answers come back as soon
   as the quota does.

**How the limit per user protects the quotas.** The limit of 20 messages per 10 minutes for each logged in user
(see "Privacy and limits") is checked **before** any model is called. One person, or a script with one account,
can therefore use at most 20 requests of the quota in 10 minutes; the 21st costs nothing and gets `429
RATE_LIMITED`. Since the counters are in the database (`rate_limit_hits`), the limit is the same on every
instance of the server: a user can not get 20 messages on each of the 10 instances. Registering many accounts
would get around it (there is no limit on registration yet), and the limit is per user, not for the whole app.

**What is still missing.** A counter for the whole app (messages per minute for all users) to stop asking a
provider that is certainly out of quota, and a paid plan when the free one is not enough. With 100 active users,
the quotas run out within minutes and most clients get the keyword answer: see `docs/scaling.md`, point 3.

## Storage

The schema already has what is needed (`server/prisma/schema.prisma`); no migration.

| Model              | Field                    | Use                                                                                                                                                                  |
| ------------------ | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ChatConversation` | `id`                     | Id of the conversation, sent back to the app                                                                                                                         |
|                    | `userId`                 | The logged-in user, or `null` (a guest can chat)                                                                                                                     |
|                    | `createdAt`, `updatedAt` | Dates                                                                                                                                                                |
| `ChatMessage`      | `id`                     |                                                                                                                                                                      |
|                    | `conversationId`         | Relation to the conversation (deleted with it)                                                                                                                       |
|                    | `role`                   | `USER` or `ASSISTANT` (enum `ChatRole`)                                                                                                                              |
|                    | `content`                | The text: what the client wrote, or `reply`                                                                                                                          |
|                    | `meta`                   | JSON, only on `ASSISTANT` messages: `{ category, urgency, action, language, source }` where `source` is `"llm"` or `"fallback"`                                      |
|                    | `flag`                   | `null`, or the enum `ChatMessageFlag` (`OFF_TOPIC` / `ABUSIVE` / `HARMFUL`, stored lowercase) on a message of the client that the model judged not ok (see "Safety") |
|                    | `createdAt`              | Order of the messages                                                                                                                                                |

A conversation belongs to its user: only that user can read or continue it. A conversation without
a `userId` is only reachable with its id.

## Offer to save a need

When no trade of the app fits what the client looks for (a beekeeper, a magician, a pool technician...), the
bot does not suggest unrelated providers. The reply says, in the language and script of the client, that
there is no professional for this yet, and `action` is `offer_save_need` with `category: null` and `need`:
the **client's own words** for what they look for, copied as written (never translated, corrected or
completed, at most 100 characters). The app then shows "Enregistrer ma demande", and a tap sends the
message and the `need` to `POST /api/needs` (`text` and `keyword`, task M31, server part).

- **Gemini and Groq.** Both prompts explain it: first reason about the closest trade (slang, a part, a brand
  of one of our trades); only when sure that no trade covers the request, or when the 2 questions are used,
  answer with `offer_save_need`. A vague message or a word that may be one of our trades stays `ask_more`.
- **The model is never trusted.** The server keeps `need` only if these words are really in the message of
  the client (or in the previous one), as whole words, with no insult. Otherwise it takes the word of the
  client itself (the same rule as "The words of the client"); if there is none, the offer is dropped and the
  keyword fallback answers (it asks for details). Any other action has `need: null`.
- **Keyword fallback.** It asks for details first (`ask_more`, with the word of the client). When the
  previous message already had a word of the client that no trade matches, and this message has another
  one or says it again, it does not ask a third time: `offer_save_need`, with a fixed sentence that repeats
  the word between quotes, in the script of the client. A place after a vague message ("Fl koujina" after
  "chnowa na3mel") is not this case: it asks again. An insult is never repeated or offered.
- The derja sentences of the fixed offer are new: to be read by Malek, like the other fixed texts.

## Privacy and limits

- **Sent to Gemini (and to Groq when Gemini fails):** only the text of the current message and of the
  recent messages of the same conversation, plus the system prompt. **Never** the name, phone, email, address, user id or
  position of the client. The position is used on our server, for the provider search only.
- **Why:** the free tier may use the data to improve Google's products. A client can still type
  personal data in a message, so the server removes phone numbers and email addresses from the text
  before it is sent (the stored message is this same masked text, never the original). The prompt also tells the bot not to
  ask for personal data.
- **Message length:** at most 1000 characters; longer is refused with 400 `VALIDATION_ERROR`.
- **History:** the last 10 messages of the conversation are sent, older ones are dropped.
- **Rate limit:** our own, in front of the models: 20 messages per 10 minutes for each logged in user,
  then 429 `RATE_LIMITED` with a `Retry-After` header (seconds). It is checked before the message is saved
  and before any model is called. It is a sliding window whose counters are **in the database** (table
  `rate_limit_hits`, `server/lib/rate-limit.ts`, reusable: login and password reset can use it with their own
  key and limits), so the limit is the same on every instance of the server (Vercel) and survives a restart.
  If the database can not be reached, the limiter falls back on the memory of the instance (the limit is then
  per instance) and the chat keeps working.
- **Cost and quota:** the free tier has its own limits. When Gemini answers 429 the client does not
  see it: Groq, then the fallback answer (see "AI quotas").
- **No secret in logs:** the key, the full prompt and the full messages are not logged.

## Examples

What the bot should answer for these messages (this table also becomes test data).

| #   | Message                                                          | Language | `category`    | `urgency` | `action`            | Why                                                               |
| --- | ---------------------------------------------------------------- | -------- | ------------- | --------- | ------------------- | ----------------------------------------------------------------- |
| 1   | J'ai une fuite d'eau sous l'évier, ça coule partout              | fr       | `plumbing`    | `urgent`  | `suggest_providers` | **Emergency**: water damage is growing                            |
| 2   | Je cherche quelqu'un pour peindre mon salon la semaine prochaine | fr       | `painting`    | `low`     | `suggest_providers` | Planned work                                                      |
| 3   | المكيف في غرفتي ما يبردش                                         | ar       | `ac-repair`   | `normal`  | `suggest_providers` | A cooling problem, no danger                                      |
| 4   | الضو يقطع كل شوية في الدار                                       | derja    | `electricity` | `normal`  | `suggest_providers` | Derja, Arabic script                                              |
| 5   | 3andi mochkla fil robinet                                        | derja    | `plumbing`    | `normal`  | `suggest_providers` | Derja, Latin script                                               |
| 6   | ri7et gaz fil dar, chnowa na3mel ?                               | derja    | `null`        | `urgent`  | `answer`            | **Emergency**: gas smell, safety advice, 198                      |
| 7   | el ghassala ma tkhdemch                                          | derja    | `appliances`  | `normal`  | `suggest_providers` | Washing machine                                                   |
| 8   | I need an electrician tomorrow morning to fit 3 sockets          | en       | `electricity` | `low`     | `open_booking`      | The client wants to book                                          |
| 9   | How do I cancel my booking?                                      | en       | `null`        | `low`     | `answer`            | Question about booking                                            |
| 10  | Quel temps fera-t-il demain à Tunis ?                            | fr       | `null`        | `low`     | `answer`            | **Off-topic**: polite refusal, offers to help with a home problem |

## What is not decided here

- The route, its request and response format and its error codes: the task that builds the route
  adds them to `docs/api-contract.md`.
- The chat screen in the app.
- The final values of the limits (1000 characters, 10 messages, 20 per 10 minutes) and of the timeout.
