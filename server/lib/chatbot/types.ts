import { z } from 'zod';

// The shape of the answer of the chatbot, as written in docs/chatbot.md ("The JSON reply").
// The same schema is used twice: it is turned into a JSON schema that tells Gemini what to answer,
// and it validates what Gemini answered (the model is never trusted).

// The slugs of prisma/data/categories.ts (baseCategories, then newCategories), in the same order. The bot
// never invents one: tests/chatbot/types.test.ts fails if this list and the seed differ. A trade created
// later by an admin (trade requests, M25) is not in this list: see lib/chatbot/trades.ts.
export const CATEGORY_SLUGS = [
  'plumbing',
  'electricity',
  'ac-repair',
  'carpentry',
  'painting',
  'cleaning',
  'locksmith',
  'appliances',
  'gardening',
  'masonry',
  'tiling',
  'heating',
  'ironwork',
  'aluminium-joinery',
  'moving',
  'satellite-tv',
] as const;

export const URGENCIES = ['low', 'normal', 'urgent'] as const;
export const ACTIONS = ['ask_more', 'suggest_providers', 'open_booking', 'answer'] as const;
// Derja is `derja` whatever the script (Arabic or Latin).
export const LANGUAGES = ['fr', 'ar', 'derja', 'en'] as const;

export type CategorySlug = (typeof CATEGORY_SLUGS)[number];
export type Urgency = (typeof URGENCIES)[number];
export type ChatAction = (typeof ACTIONS)[number];
export type ChatLanguage = (typeof LANGUAGES)[number];

export const MAX_REPLY_LENGTH = 600;

// The schema of an answer for a given list of slugs. The static list (CATEGORY_SLUGS) is the one of the
// seed; a list read from the database (lib/chatbot/trades.ts) also holds the trades that an admin
// created after accepting a trade request.
export function makeChatReplySchema(slugs: readonly [string, ...string[]]) {
  return (
    z
      .object({
        // What the client sees, in the language (and script) of the client's message.
        reply: z.string().trim().min(1).max(MAX_REPLY_LENGTH),
        // One of our categories, or null when no trade fits (question, emergency, off-topic...).
        category: z.enum(slugs).nullable(),
        urgency: z.enum(URGENCIES),
        action: z.enum(ACTIONS),
        language: z.enum(LANGUAGES),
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
      )
  );
}

export const chatReplySchema = makeChatReplySchema(CATEGORY_SLUGS);

export type ChatReply = Omit<z.infer<typeof chatReplySchema>, 'category'> & {
  category: CategorySlug | null;
};

// The JSON schema sent to Gemini (with responseMimeType application/json), built from the zod schema
// so it is written once. The `$schema` keyword is left out: it is not needed in a request.
export const chatReplyJsonSchema: Record<string, unknown> = Object.fromEntries(
  Object.entries(z.toJSONSchema(chatReplySchema)).filter(([key]) => key !== '$schema'),
);
