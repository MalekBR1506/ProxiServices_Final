import { z } from 'zod';

import { LANGUAGES } from '@/lib/chatbot/types';
import { CATEGORY_SLUGS } from '@/lib/chatbot/types';
import { WHEN_VALUES } from '@/lib/chatbot/when';

// Input rules of POST /api/chat. Errors are turned into the contract shape
// ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in lib/api-error.ts.

export const MAX_MESSAGE_LENGTH = 1000;

// A missing field says "Required" (like the other schemas), any other wrong type says so.
const required = (type: string) => ({
  error: (issue: { input?: unknown }) => (issue.input === undefined ? 'Required' : type),
});

// The id of a ChatConversation (a cuid string, see schema.prisma). Its format is not checked here: an
// id that does not exist is refused later, by the lookup of the conversation. Only an empty or
// absurdly long value is refused now, like providerIdSchema.
const conversationId = z
  .string(required('Must be a string'))
  .trim()
  .min(1, 'Must not be empty')
  .max(64, 'Must be at most 64 characters');

// Trimmed first, so "   " is empty. The length counts the characters of the trimmed text.
const message = z
  .string(required('Must be a string'))
  .trim()
  .min(1, 'Must not be empty')
  .max(MAX_MESSAGE_LENGTH, `Must be at most ${MAX_MESSAGE_LENGTH} characters`);

// The position of the user, in degrees (the body is JSON: real numbers, not text). NaN and Infinity
// are refused by z.number().
const lat = z
  .number(required('Must be a number'))
  .min(-90, 'Must be at least -90')
  .max(90, 'Must be at most 90');
const lng = z
  .number(required('Must be a number'))
  .min(-180, 'Must be at least -180')
  .max(180, 'Must be at most 180');

// POST /api/chat  { conversationId?, message, lat?, lng? }
// A first message has no conversationId; the answer gives the id to send with the next ones. lat and
// lng come together or not at all (the same rule as the search of providers).
export const chatRequestSchema = z
  .object({
    conversationId: conversationId.optional(),
    message,
    lat: lat.optional(),
    lng: lng.optional(),
    // A tap on a "Waktech ?" chip: the client says when, for the category of the last answer. The
    // server then does not call a model: it searches the providers who are free (docs/chatbot.md).
    when: z.enum(WHEN_VALUES, { error: 'Must be now, today, tomorrow or flexible' }).optional(),
    category: z.enum(CATEGORY_SLUGS, { error: 'Unknown category' }).optional(),
    // The language of the last answer (the reply of a chip is in it); French when missing.
    language: z.enum(LANGUAGES, { error: 'Must be fr, ar, derja or en' }).optional(),
  })
  .refine((value) => value.when === undefined || value.category !== undefined, {
    path: ['category'],
    error: 'Required when "when" is sent',
  })
  .refine((value) => value.lat === undefined || value.lng !== undefined, {
    path: ['lng'],
    error: 'lat and lng must be sent together',
  })
  .refine((value) => value.lng === undefined || value.lat !== undefined, {
    path: ['lat'],
    error: 'lat and lng must be sent together',
  });

export type ChatRequest = z.infer<typeof chatRequestSchema>;
