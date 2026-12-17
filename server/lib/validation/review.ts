import { z } from 'zod';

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
