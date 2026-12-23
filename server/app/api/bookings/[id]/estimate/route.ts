import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { decideEstimate } from '@/lib/booking/estimate';
import { bookingNotFound, estimateNotPending, withNoStore } from '@/lib/booking/responses';
import { bookingIdSchema, decideEstimateSchema } from '@/lib/validation/booking';

// Client route: confirm or refuse the estimated price of one of their bookings (M35). Answers 200
// { booking }. A refused estimate cancels the booking (`cancelReason: "ESTIMATE_REFUSED"`).
//  - 403: not a client.
//  - 404: the booking does not exist or is not the client's.
//  - 409 ESTIMATE_NOT_PENDING: the estimate was already answered, or the booking has none, or it is no
//    longer ACCEPTED (cancelled in the meantime).
// See docs/api-contract.md, "Answer the estimated price".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = decideEstimateSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await decideEstimate(auth.user.id, id.data, parsed.data.decision);
  switch (result.kind) {
    case 'decided':
      return authJson({ booking: result.booking }, 200);
    case 'not-found':
      return bookingNotFound();
    case 'not-pending':
      return estimateNotPending();
  }
}
