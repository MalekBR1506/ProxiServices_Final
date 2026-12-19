import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { bookingNotFound, withNoStore } from '@/lib/booking/responses';
import { createReview } from '@/lib/review/create';
import { bookingNotCompleted, reviewAlreadyExists, reviewCreated } from '@/lib/review/responses';
import { bookingIdSchema } from '@/lib/validation/booking';
import { createReviewSchema } from '@/lib/validation/review';

// Client route: review one of their bookings. Answers 201 { review }.
//  - 404: the booking does not exist or is not the caller's (the same answer for both).
//  - 409 BOOKING_NOT_COMPLETED: only a COMPLETED booking can be reviewed.
//  - 409 REVIEW_ALREADY_EXISTS: a booking has at most one review.
// See docs/api-contract.md, "Review a booking".
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = createReviewSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createReview(auth.user, id.data, parsed.data);
  switch (result.kind) {
    case 'created':
      return reviewCreated(result.review);
    case 'not-found':
      return bookingNotFound();
    case 'not-completed':
      return bookingNotCompleted();
    case 'already-reviewed':
      return reviewAlreadyExists();
  }
}
