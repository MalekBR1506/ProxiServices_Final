import { z } from 'zod';

import type { ChatFlagReason, ChatFlagStatus } from '../../app/generated/prisma/client';

// Input rules of the chat flag routes (docs/api-contract.md, "Chat flags"). Errors are turned into the
// contract shape by validationError in lib/api-error.ts.

export const CHAT_FLAG_REASONS = [
  'WRONG_TRADE',
  'WRONG_LANGUAGE',
  'RUDE',
  'OTHER',
] as const satisfies readonly ChatFlagReason[];

export const CHAT_FLAG_STATUSES = ['OPEN', 'REVIEWED'] as const satisfies readonly ChatFlagStatus[];

export const COMMENT_MAX = 300;
// The text of an answer is looked for in the database: a text longer than any answer can not exist.
export const ANSWER_MAX = 5000;
// The note of an admin, kept in the admin log (same limit as the reports).
export const NOTE_MAX = 500;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
const MAX_ID_LENGTH = 64;

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

// POST /api/chat/flags. The user is the logged-in user. The answer is given by its id OR by its text
// (exactly one of the two).
export const createChatFlagSchema = z
  .object({
    messageId: text()
      .min(1, 'Required')
      .max(MAX_ID_LENGTH, `Must be at most ${MAX_ID_LENGTH} characters`)
      .optional(),
    answer: text()
      .trim()
      .min(1, 'Must not be empty')
      .max(ANSWER_MAX, `Must be at most ${ANSWER_MAX} characters`)
      .optional(),
    reason: z.enum(CHAT_FLAG_REASONS, {
      error: (issue) =>
        issue.input === undefined
          ? 'Required'
          : 'Must be WRONG_TRADE, WRONG_LANGUAGE, RUDE or OTHER',
    }),
    // A comment of only spaces is no comment.
    comment: text()
      .trim()
      .max(COMMENT_MAX, `Must be at most ${COMMENT_MAX} characters`)
      .transform((comment) => comment || undefined)
      .optional(),
  })
  .superRefine((body, context) => {
    if (body.messageId === undefined && body.answer === undefined) {
      context.addIssue({
        code: 'custom',
        path: ['messageId'],
        message: 'Send messageId or answer',
      });
    }
    if (body.messageId !== undefined && body.answer !== undefined) {
      context.addIssue({
        code: 'custom',
        path: ['answer'],
        message: 'Send messageId or answer, not both',
      });
    }
  });

export type CreateChatFlagInput = z.infer<typeof createChatFlagSchema>;

const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// GET /api/admin/chat-flags?reason=&status=&page=&limit=
export const adminChatFlagsQuerySchema = z.object({
  reason: z
    .enum(CHAT_FLAG_REASONS, { error: 'Must be WRONG_TRADE, WRONG_LANGUAGE, RUDE or OTHER' })
    .optional(),
  status: z.enum(CHAT_FLAG_STATUSES, { error: 'Must be OPEN or REVIEWED' }).optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type AdminChatFlagsQuery = z.infer<typeof adminChatFlagsQuerySchema>;

// PATCH /api/admin/chat-flags/[id]  { "status": "REVIEWED", "adminNote"?: string }
export const reviewChatFlagSchema = z.object({
  status: z.literal('REVIEWED', {
    error: (issue) => (issue.input === undefined ? 'Required' : 'Must be REVIEWED'),
  }),
  adminNote: text()
    .trim()
    .max(NOTE_MAX, `Must be at most ${NOTE_MAX} characters`)
    .transform((note) => note || undefined)
    .optional(),
});

export type ReviewChatFlagInput = z.infer<typeof reviewChatFlagSchema>;

export const chatFlagIdSchema = z.string().min(1).max(MAX_ID_LENGTH);
