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
                         ├─ if action = suggest_providers: searchProviders(category, lat, lng)
                         └─ store the exchange, answer the app
```

- **Provider:** Google Gemini API (free tier), called with the official `@google/genai` SDK. The
  SDK is not installed yet; it is added in the task that builds the route, after asking.
- **Only the server talks to Gemini.** The key is `LLM_API_KEY` in `server/.env`. It is never in the
  app, never in a log, never in a commit.
- **Model:** the name is read from `LLM_MODEL` (not hard-coded). Proposal: **`gemini-3.8-flash`**,
  which Google's models page lists as a stable Flash model on 2026-12-03; `gemini-3.5-flash-lite` is
  the cheaper fallback if the quota is a problem. _To be confirmed by Malek._ Check the free-tier
  quota of the chosen model in Google AI Studio before relying on it: it was not verifiable from the
  models page.
- **System prompt:** fixed text in `server/lib/chatbot/prompt.ts` _(planned, step 3)_. It lists the
  categories, the rules (below) and the output format.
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
  "action": "suggest_providers", // "ask_more" | "suggest_providers" | "open_booking" | "answer"
  "language": "fr", // "fr" | "ar" | "derja" | "en"
}
```

| Field      | Rules                                                                                                 |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| `reply`    | Required, not empty, at most 600 characters. Same language (and script) as the client's message.      |
| `category` | A slug of the list below, or `null` when there is no trade for the problem. Anything else is invalid. |
| `urgency`  | `urgent` only for danger or damage that is growing (water leak, burning smell, locked out at night).  |
| `action`   | What the app does next, see below.                                                                    |
| `language` | Language of the client's message. Derja is `derja` whatever the script.                               |

**Actions**

| `action`            | When                                                            | What the app does                                       |
| ------------------- | --------------------------------------------------------------- | ------------------------------------------------------- |
| `ask_more`          | The problem is too vague to choose a category                   | Shows the reply, waits for the next message             |
| `suggest_providers` | The category is clear                                           | Shows the reply and the providers found by the search   |
| `open_booking`      | The client clearly wants to book now                            | Shows a button that opens the booking screen, prefilled |
| `answer`            | A question about the app or booking, an emergency, or off-topic | Shows the reply only                                    |

Consistency rules, checked by zod after the structure: `suggest_providers` and `open_booking` need a
`category`; `ask_more` has `category: null`.

**Emergencies.** For a danger to people (gas smell, fire, electric shock) the bot does not look for
a provider: `category: null`, `urgency: "urgent"`, `action: "answer"`, and the reply tells the client
to get to safety first and to call the Protection Civile (198). For urgent damage a provider can fix
(a water leak), the category is set and the providers are suggested.

## Categories

The exact slugs of the first 8 categories of `server/prisma/data/categories.ts` (`baseCategories`). The 8 trades of `newCategories` (below the table) are known too. The bot never invents a category.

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

Trades added with the trade requests (R21, M25): `gardening` (Jardinage), `masonry` (Maçonnerie), `tiling`
(Carrelage), `heating` (Chauffage et chauffe-eau), `ironwork` (Ferronnerie), `aluminium-joinery`
(Menuiserie aluminium), `moving` (Déménagement), `satellite-tv` (Parabole et TV). A water heater stays
with `plumbing` (its keywords were there first); `heating` has radiator, boiler and central heating.

**Trades read from the database.** `server/lib/chatbot/trades.ts` reads the table `categories` (cached 5
minutes, cleared when an admin accepts a trade request that creates a trade) and gives the list for the
prompt (`tradeListForPrompt`) and the schema that checks the answer (`getChatReplySchema`), so a trade
created by an admin is known by the bot without a code change. When the database can not be read, the
last list is used, then the static slugs of the seed. Keywords for the keyword fallback are still written
in `categories.ts`: a trade created by an admin has none until someone adds them, so the fallback asks
for more details for it, while Gemini and Groq can answer for it.

**Derja words, validated by Malek (2026-12-22).** The `derjaLatin` and `derjaAr` keywords of the 8 new
trades are exactly these words, nothing else (the French, English and standard Arabic keywords are in
`categories.ts`). "alu" is never a keyword.

| Trade               | Latin letters                | Arabic letters   |
| ------------------- | ---------------------------- | ---------------- |
| `gardening`         | jnina, jardin, gazon         | جنينة            |
| `masonry`           | banney, maçon                | بنّاي, ماصون      |
| `tiling`            | carro, carrelage, blat       | كارو, بلاط       |
| `heating`           | chauffage, sakhan            | شوفاج, سخان      |
| `ironwork`          | 7added                       | حدّاد             |
| `aluminium-joinery` | aluminium, fenetre aluminium | ألومينيوم        |
| `moving`            | demenagement, tan9il         | تنقيل            |
| `satellite-tv`      | parabole, antenne, recepteur | بارابول, ريسيفور |

"حداد" now belongs to `ironwork` only: it was removed from `locksmith` (which keeps حدادة, قفل, مفتاح...).

If a category is added to the seed, it must be added to the zod enum and to the prompt in the same
change. The enum is built from one list in `server/lib/chatbot/` _(planned, step 2)_ and a test
checks that it matches the categories of the database.

## Fallback

Gemini can be down, slow, out of quota or can return something that is not valid. In any of these
cases (network error, timeout of 8 seconds, HTTP 429 or 5xx from Gemini, empty answer, invalid JSON,
a reply that fails the zod schema) the server does not show an error to the client. It uses a
**keyword fallback**:

1. Normalise the message: lower case, no accents, no Arabic diacritics, Latin digits used as letters
   in derja (3, 7, 9...) kept as they are.
2. Look for keywords per category and per language, in French, English, Arabic script and derja in
   Latin script. Examples: `plumbing` → _fuite, robinet, plombier, leak, tap, تسرب, سباك, robinet,
   robini_; `electricity` → _courant, prise, disjoncteur, الضو, كهرباء, el dhaw_; `ac-repair` →
   _clim, climatiseur, مكيف, mkayef_.
3. Danger words (_gaz, brulé, incendie, ريحة قاز, ri7et gaz_) give `urgent`; "urgent", "vite",
   "دبّر", "tawa" raise the urgency; otherwise `normal`.
4. One match: `action: "suggest_providers"` with that category. No match: `ask_more`. Several
   categories: the one with the most matches, else `ask_more`.
5. `reply` comes from a fixed template in French, Arabic or English (derja gets the Arabic one).
6. The stored message is marked `source: "fallback"` so it can be counted.

The fallback keywords and templates are plain data in `server/lib/chatbot/` _(planned)_, with tests.

## Storage

The schema already has what is needed (`server/prisma/schema.prisma`); no migration.

| Model              | Field                    | Use                                                                                                                             |
| ------------------ | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `ChatConversation` | `id`                     | Id of the conversation, sent back to the app                                                                                    |
|                    | `userId`                 | The logged-in user, or `null` (a guest can chat)                                                                                |
|                    | `createdAt`, `updatedAt` | Dates                                                                                                                           |
| `ChatMessage`      | `id`                     |                                                                                                                                 |
|                    | `conversationId`         | Relation to the conversation (deleted with it)                                                                                  |
|                    | `role`                   | `USER` or `ASSISTANT` (enum `ChatRole`)                                                                                         |
|                    | `content`                | The text: what the client wrote, or `reply`                                                                                     |
|                    | `meta`                   | JSON, only on `ASSISTANT` messages: `{ category, urgency, action, language, source }` where `source` is `"llm"` or `"fallback"` |
|                    | `createdAt`              | Order of the messages                                                                                                           |

A conversation belongs to its user: only that user can read or continue it. A conversation without
a `userId` is only reachable with its id.

## Privacy and limits

- **Sent to Gemini:** only the text of the current message and of the recent messages of the same
  conversation, plus the system prompt. **Never** the name, phone, email, address, user id or
  position of the client. The position is used on our server, for the provider search only.
- **Why:** the free tier may use the data to improve Google's products. A client can still type
  personal data in a message, so the server removes phone numbers and email addresses from the text
  before it is sent (the stored message keeps the original). The prompt also tells the bot not to
  ask for personal data.
- **Message length:** at most 500 characters; longer is refused with 400 `VALIDATION_ERROR`.
- **History:** the last 10 messages of the conversation are sent, older ones are dropped.
- **Rate limit:** our own, in front of Gemini: 20 messages per minute per user (per IP for a
  guest), then 429 `RATE_LIMITED` with a `Retry-After` header. Proposed values; Imen's rate-limit
  work (I13) should provide the shared limiter.
- **Cost and quota:** the free tier has its own limits. When Gemini answers 429 the client does not
  see it: the fallback answers (see above).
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
- The final values of the limits (500 characters, 10 messages, 20 per minute) and of the timeout.
