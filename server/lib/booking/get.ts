import type { Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { ownBookings } from './access';
import { expireRequests } from './expire';
import { bookingSelect, serializeBooking, type BookingObject } from './serialize';

// One booking of the caller (docs/api-contract.md, "Get one booking"). The id and the ownership are
// checked in ONE query: a booking that does not exist and a booking that belongs to somebody else
// both give null, so the route can not tell them apart (and neither can the caller).
export async function getBooking(
  user: { id: string; role: Role },
  id: string,
): Promise<BookingObject | null> {
  await expireRequests({ id, ...ownBookings(user) });
  const row = await prisma.booking.findFirst({
    where: { id, ...ownBookings(user) },
    select: bookingSelect,
  });
  return row ? serializeBooking(row) : null;
}
