import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson, forbidden } from '@/lib/auth/responses';
import {
  bookingNotFound,
  bookingTooEarly,
  estimateNotConfirmed,
  estimateRequired,
  finalPriceReasonRequired,
  finalPriceRequired,
  invalidTransition,
  withNoStore,
} from '@/lib/booking/responses';
import { changeBookingStatus } from '@/lib/booking/status';
import { canRequestStatus } from '@/lib/booking/transitions';
import { bookingIdSchema, updateBookingStatusSchema } from '@/lib/validation/booking';

// Client or provider route: change the status of one of their bookings, following the lifecycle of
// docs/bookings.md. Answers 200 { booking }.
//  - 403: this role can never ask for that status (a client sends ACCEPTED, a provider sends CANCELLED).
//    The answer does not depend on the booking, so it tells nothing about it.
//  - 404: the booking does not exist or is not the caller's (the same answer for both).
//  - 409 INVALID_TRANSITION: the current status does not allow the change; the answer says `from` and `to`.
//  - 400 VALIDATION_ERROR on `finalPriceMillimes`: COMPLETED without the final price, or a price with another status.
//  - 409 BOOKING_TOO_EARLY: IN_PROGRESS before the day of the booking, Tunisia time.
//  - 400 on `estimate`: ACCEPTED without the estimated price (M35). 409 ESTIMATE_NOT_CONFIRMED: IN_PROGRESS
//    while the client has not confirmed it. 400 on `finalPriceReason`: COMPLETED more than 20 % above it.
// See docs/api-contract.md, "Change the status".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = updateBookingStatusSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  if (!canRequestStatus(parsed.data.status, auth.user.role)) return forbidden();

  const result = await changeBookingStatus(auth.user, id.data, parsed.data.status, {
    finalPriceMillimes: parsed.data.finalPriceMillimes,
    finalPriceReason: parsed.data.finalPriceReason,
    estimate: parsed.data.estimate,
  });
  switch (result.kind) {
    case 'updated':
      return authJson({ booking: result.booking }, 200);
    case 'not-found':
      return bookingNotFound();
    case 'too-early':
      return bookingTooEarly();
    case 'price-required':
      return finalPriceRequired();
    case 'estimate-required':
      return estimateRequired();
    case 'estimate-not-confirmed':
      return estimateNotConfirmed();
    case 'reason-required':
      return finalPriceReasonRequired();
    case 'invalid-transition':
      return invalidTransition(result.from, result.to);
  }
}
