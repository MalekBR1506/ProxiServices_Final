import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { createBooking } from '@/lib/booking/create';
import {
  bookingCreated,
  providerNotFound,
  serviceNotOfProvider,
  slotTaken,
  withNoStore,
} from '@/lib/booking/responses';
import { createBookingSchema } from '@/lib/validation/booking';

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

  const result = await createBooking(auth.user.id, parsed.data);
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
