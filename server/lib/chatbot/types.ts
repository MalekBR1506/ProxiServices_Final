import { z } from 'zod';

// The shape of the answer of the chatbot, as written in docs/chatbot.md ("The JSON reply").
// The same schema is used twice: it is turned into a JSON schema that tells Gemini what to answer,
// and it validates what Gemini answered (the model is never trusted).

// The slugs of the categories of prisma/seed.ts, in the same order. The bot never invents one:
// tests/chatbot/types.test.ts fails if this list and the seed differ.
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
export const ACTIONS = ['ask_more', 'suggest_providers', 'open_booking', 'answer'] as const;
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

export const chatReplySchema = z
  .object({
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
  })
  // Rules that link two fields (docs/chatbot.md, "Actions"). A JSON schema can not say them, so
  // they are only checked here, after the structure.
  .refine((value) => value.action !== 'ask_more' || value.category === null, {
    path: ['category'],
    message: 'Must be null when the action is ask_more',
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
export const chatReplyJsonSchema: Record<string, unknown> = Object.fromEntries(
  Object.entries(z.toJSONSchema(chatReplySchema)).filter(([key]) => key !== '$schema'),
);
