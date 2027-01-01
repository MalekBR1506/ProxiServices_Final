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
