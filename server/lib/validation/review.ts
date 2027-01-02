import { z } from 'zod';

import { DEFAULT_LIMIT, MAX_LIMIT } from './booking';

// Input rules of the review route (docs/api-contract.md, "Reviews"). Errors are turned into the
// contract shape ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in
// lib/api-error.ts. The booking that is reviewed is in the URL (POST /api/bookings/{id}/review):
// check it with bookingIdSchema from ./booking, not in the body.

export const RATING_MIN = 1;
export const RATING_MAX = 5;
export const COMMENT_MIN = 1;
// Review.comment is a Text column, so the limit is the contract's, not the database's.
export const COMMENT_MAX = 1000;

// POST /api/bookings/{id}/review. Whatever else the body contains (clientId, providerId, bookingId,
// photos...) is ignored: the client is the logged-in user and the provider is the one of the booking.
// A rating is a whole number: 2.5, "5" and NaN are refused, not rounded.
export const createReviewSchema = z.object({
  rating: z
    .number({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a number') })
    .int('Must be an integer')
    .min(RATING_MIN, `Must be at least ${RATING_MIN}`)
    .max(RATING_MAX, `Must be at most ${RATING_MAX}`),
  // A comment of only spaces is empty.
  comment: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') })
    .trim()
    .min(COMMENT_MIN, `Must be at least ${COMMENT_MIN} character`)
    .max(COMMENT_MAX, `Must be at most ${COMMENT_MAX} characters`),
});

export type CreateReviewInput = z.infer<typeof createReviewSchema>;

// ---- List a provider's reviews ----------------------------------------------------------------------

// The pagination rules of the contract (docs/api-contract.md, "Pagination"), the same as the booking
// and admin lists: 20 by default, 50 at most.
export const REVIEWS_DEFAULT_LIMIT = DEFAULT_LIMIT;
export const REVIEWS_MAX_LIMIT = MAX_LIMIT;

// A query parameter arrives as text: only a plain whole number is accepted ("abc", "0", "-1" and
// "1.5" are refused).
const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// The orders of the list: the newest first (the default), the best or the worst rating first.
export const REVIEW_SORTS = ['recent', 'best', 'worst'] as const;
export type ReviewSort = (typeof REVIEW_SORTS)[number];

// GET /api/providers/{id}/reviews?page=&limit=&sort=
export const listReviewsQuerySchema = z.object({
  sort: z.enum(REVIEW_SORTS, { error: 'Must be recent, best or worst' }).optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber
    .pipe(z.number().max(REVIEWS_MAX_LIMIT, `Must be at most ${REVIEWS_MAX_LIMIT}`))
    .optional(),
});

export type ListReviewsQuery = z.infer<typeof listReviewsQuerySchema>;

// ---- Reply of the provider ----------------------------------------------------------------------------

export const REPLY_MIN = 2;
// Review.reply is a Text column, so the limit is the contract's, not the database's.
export const REPLY_MAX = 500;

// POST and PATCH /api/reviews/{id}/reply. A reply of only spaces is empty.
export const replyReviewSchema = z.object({
  reply: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') })
    .trim()
    .min(REPLY_MIN, `Must be at least ${REPLY_MIN} characters`)
    .max(REPLY_MAX, `Must be at most ${REPLY_MAX} characters`),
});

export type ReplyReviewInput = z.infer<typeof replyReviewSchema>;
