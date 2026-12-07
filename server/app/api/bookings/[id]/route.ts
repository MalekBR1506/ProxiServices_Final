import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { getBooking } from '@/lib/booking/get';
import { bookingNotFound } from '@/lib/booking/responses';
import { bookingIdSchema } from '@/lib/validation/booking';

// Client or provider route: one booking, only for its two parties (the client who created it and the
// provider it was sent to). Anybody else gets 404 NOT_FOUND, the same answer as for a booking that
// does not exist, so the route does not reveal that it exists. Answers 200 { booking }.
// See docs/api-contract.md, "Get one booking".
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return bookingNotFound();

  const booking = await getBooking(auth.user, id.data);
  if (!booking) return bookingNotFound();

  return authJson({ booking }, 200);
}
