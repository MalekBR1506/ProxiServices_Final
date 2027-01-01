import { authJson } from '@/lib/auth/responses';

// Answers of the review routes, in the contract shape { error: { code, message } }, all `no-store`.
// The 404 for a booking that does not exist or is not the caller's is bookingNotFound() of
// lib/booking/responses.ts.

export function reviewCreated(review: unknown): Response {
  return authJson({ review }, 201);
}

// 409: the booking is not finished, so it can not be reviewed yet.
export function bookingNotCompleted(): Response {
  return authJson(
    { error: { code: 'BOOKING_NOT_COMPLETED', message: 'The booking is not completed yet.' } },
    409,
  );
}

// 409: a booking has at most one review.
export function reviewAlreadyExists(): Response {
  return authJson(
    { error: { code: 'REVIEW_ALREADY_EXISTS', message: 'This booking already has a review.' } },
    409,
  );
}

// ---- The reply of a provider ----

export function replySaved(review: unknown, status: 200 | 201): Response {
  return authJson({ review }, status);
}

// 404: the review does not exist or is not about the caller (the same answer for both).
export function reviewNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Review not found.' } }, 404);
}

// 409: a review has at most one reply.
export function replyAlreadyExists(): Response {
  return authJson(
    { error: { code: 'REPLY_ALREADY_EXISTS', message: 'This review already has a reply.' } },
    409,
  );
}

// 409: there is no reply to change yet.
export function replyNotFound(): Response {
  return authJson(
    { error: { code: 'REPLY_NOT_FOUND', message: 'This review has no reply yet.' } },
    409,
  );
}

// 409: the reply can only be changed for 24 hours after the first one.
export function replyEditExpired(): Response {
  return authJson(
    {
      error: {
        code: 'REPLY_EDIT_EXPIRED',
        message: 'The reply can only be changed during the 24 hours after it was written.',
      },
    },
    409,
  );
}
