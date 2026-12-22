import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { createBooking } from '@/lib/booking/create';
import { listBookings } from '@/lib/booking/list';
import {
  bookingCreated,
  invalidSlot,
  outOfRange,
  outsideHours,
  providerNotFound,
  serviceNotOfProvider,
  slotTaken,
  withNoStore,
} from '@/lib/booking/responses';
import { checkSlot, isUrgentOpen } from '@/lib/booking/slot';
import { createBookingSchema, listBookingsQuerySchema } from '@/lib/validation/booking';

// Client route: send a booking request to a provider. Answers 201 { booking } with the status
// PENDING. The client of the booking is the logged-in user, never a value of the body.
// See docs/api-contract.md, "Create a booking".
export async function POST(request: Request) {
  const auth = await requireRole(request, 'CLIENT');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = createBookingSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const now = new Date();
  const urgent = parsed.data.urgent === true;
  // An urgent request is for now, and only while the day is open. Any other one is a chosen slot
  // (the schema made sure that it has one).
  let scheduledAt = now;
  if (urgent) {
    if (!isUrgentOpen(now)) return outsideHours();
  } else if (parsed.data.scheduledAt) {
    scheduledAt = parsed.data.scheduledAt;
    const refusal = checkSlot(scheduledAt, now);
    if (refusal === 'out-of-range') return outOfRange();
    if (refusal === 'invalid-slot') return invalidSlot();
  }

  const result = await createBooking(auth.user.id, { ...parsed.data, scheduledAt, urgent });
  switch (result.kind) {
    case 'created':
      return bookingCreated(result.booking);
    case 'provider-not-found':
      return providerNotFound();
    case 'service-not-found':
      return serviceNotOfProvider();
    case 'slot-taken':
      return slotTaken();
  }
}

// Client or provider route: the bookings of the caller, latest time first. A client sees the bookings
// they created, a provider the bookings sent to their profile. Answers 200 { items, page, limit, total }.
// See docs/api-contract.md, "List my bookings".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const parsed = listBookingsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  return authJson(await listBookings(auth.user, parsed.data), 200);
}
