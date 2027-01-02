import { z } from 'zod';

// Input rules of the booking messages (docs/api-contract.md, "Booking messages"). The messages of the
// chat of a booking, not those of the chatbot.

export const MESSAGE_MAX = 2000;

// The text is trimmed first, so a message of spaces only is empty.
export const createMessageSchema = z.object({
  text: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') })
    .trim()
    .min(1, 'Required')
    .max(MESSAGE_MAX, `Must be at most ${MESSAGE_MAX} characters`),
  // The message this one answers.
  replyToId: z.string().min(1, 'Required').max(64, 'Must be at most 64 characters').optional(),
});

export type CreateMessageInput = z.infer<typeof createMessageSchema>;

// GET /api/bookings/{id}/messages?after=<message id>
export const listMessagesQuerySchema = z.object({
  after: z.string().min(1, 'Required').max(64, 'Must be at most 64 characters').optional(),
});

export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;
