import { z } from 'zod';

// The shape of the answer of the chatbot, as written in docs/chatbot.md ("The JSON reply").
// The same schema is used twice: it is turned into a JSON schema that tells Gemini what to answer,
// and it validates what Gemini answered (the model is never trusted).

// The slugs of the first 8 categories of prisma/data/categories.ts (baseCategories), in the same
// order. The bot never invents one: tests/chatbot/types.test.ts fails if this list and the seed
// differ. The trades added later (newCategories) are not known by the bot yet.
export const CATEGORY_SLUGS = [
  'plumbing',
  'electricity',
  'ac-repair',
  'carpentry',
  'painting',
  'cleaning',
  'locksmith',
  'appliances',
] as const;

export const URGENCIES = ['low', 'normal', 'urgent'] as const;
export const ACTIONS = [
  'ask_more',
  'suggest_providers',
  'open_booking',
  'offer_save_need',
  'answer',
] as const;
// Derja is `derja` whatever the script (Arabic or Latin).
export const LANGUAGES = ['fr', 'ar', 'derja', 'en'] as const;
// What the model thinks of the message of the client (docs/chatbot.md, "Safety"): ok, or a reason why an
// admin may want to read it. Every answer has one; anything but `ok` is stored as the flag of the message.
export const SAFETIES = ['ok', 'off_topic', 'abusive', 'harmful'] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];
export type Urgency = (typeof URGENCIES)[number];
export type ChatAction = (typeof ACTIONS)[number];
export type ChatLanguage = (typeof LANGUAGES)[number];
export type Safety = (typeof SAFETIES)[number];
// The values that are stored in ChatMessage.flag.
export type MessageFlag = Exclude<Safety, 'ok'>;

export const MAX_REPLY_LENGTH = 600;
// Quick replies: up to 4 short answers that the app shows as tappable chips under a question.
export const MAX_QUICK_REPLIES = 4;
export const MAX_QUICK_REPLY_LENGTH = 30;
// One short line that describes the problem, for the booking description.
export const MAX_SUMMARY_LENGTH = 120;
// The private notes of the model (see `diagnosis` below): a few short sentences.
export const MAX_DIAGNOSIS_LENGTH = 800;
// The client's own words for what they look for (offer_save_need): the app sends them to POST /api/needs.
export const MAX_NEED_LENGTH = 100;

export const chatReplySchema = z
  .object({
    // The private notes of the model, written BEFORE the reply so that it thinks first: what is probably
    // happening, which trade, how urgent, what is still missing, and whether any advice is safe and useful
    // for exactly this situation. It is never shown to the client, never stored in the visible message and
    // never sent by the route (responses.ts picks the fields it sends). It must stay the first key: the
    // model writes the fields in this order. Optional here because the keyword fallback has none; the JSON
    // schema below makes it required for the model.
    diagnosis: z.string().trim().max(MAX_DIAGNOSIS_LENGTH).optional(),
    // What the client sees, in the language (and script) of the client's message.
    reply: z.string().trim().min(1).max(MAX_REPLY_LENGTH),
    // One of our categories, or null when no trade fits (question, emergency, off-topic...).
    category: z.enum(CATEGORY_SLUGS).nullable(),
    urgency: z.enum(URGENCIES),
    action: z.enum(ACTIONS),
    language: z.enum(LANGUAGES),
    safety: z.enum(SAFETIES),
    // The answers the client can tap to the question of `reply` (action ask_more), in the language and
    // script of the client. Optional: no quick replies is the same as an empty list.
    quickReplies: z
      .array(z.string().trim().min(1).max(MAX_QUICK_REPLY_LENGTH))
      .max(MAX_QUICK_REPLIES)
      .optional(),
    // The problem in one short line (suggest_providers or open_booking), to prefill the booking
    // description; null or missing otherwise.
    summary: z.string().trim().min(1).max(MAX_SUMMARY_LENGTH).nullable().optional(),
    // The client's own words for what they look for, as written (offer_save_need); null or missing
    // otherwise. The server checks that they are really in the message of the client.
    need: z.string().trim().min(1).max(MAX_NEED_LENGTH).nullable().optional(),
  })
  // Rules that link two fields (docs/chatbot.md, "Actions"). A JSON schema can not say them, so
  // they are only checked here, after the structure.
  .refine((value) => value.action !== 'ask_more' || value.category === null, {
    path: ['category'],
    message: 'Must be null when the action is ask_more',
  })
  .refine((value) => value.action !== 'offer_save_need' || value.category === null, {
    path: ['category'],
    message: 'Must be null when the action is offer_save_need',
  })
  .refine((value) => value.action !== 'offer_save_need' || (value.need ?? null) !== null, {
    path: ['need'],
    message: 'Required when the action is offer_save_need',
  })
  .refine(
    (value) =>
      (value.action !== 'suggest_providers' && value.action !== 'open_booking') ||
      value.category !== null,
    {
      path: ['category'],
      message: 'Required when the action is suggest_providers or open_booking',
    },
  );

export type ChatReply = z.infer<typeof chatReplySchema>;

// The JSON schema sent to Gemini (with responseMimeType application/json), built from the zod schema
// so it is written once. The `$schema` keyword is left out: it is not needed in a request.
const generatedSchema = z.toJSONSchema(chatReplySchema);

export const chatReplyJsonSchema: Record<string, unknown> = {
  ...Object.fromEntries(Object.entries(generatedSchema).filter(([key]) => key !== '$schema')),
  // The model must always write its diagnosis, first.
  required: [...new Set(['diagnosis', ...(generatedSchema.required ?? [])])],
};
