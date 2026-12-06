import type { Prisma, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { DEFAULT_LIMIT, type ListBookingsQuery } from '@/lib/validation/booking';

import { bookingSelect, serializeBooking, type BookingObject } from './serialize';

// Listing the bookings of the caller (docs/api-contract.md, "List my bookings").

export type BookingsPage = {
  items: BookingObject[];
  page: number;
  limit: number;
  total: number;
};

// Only the bookings the caller is a party of: the bookings a client created, or the bookings sent to
// the profile of a provider. The filter is built from the logged-in user, never from the request.
function ownBookings(user: { id: string; role: Role }): Prisma.BookingWhereInput {
  return user.role === 'PROVIDER' ? { provider: { userId: user.id } } : { clientId: user.id };
}

// Latest `scheduledAt` first. The two other keys keep the order stable, so a booking can not appear
// on two pages (or on none) when several have the same time.
const ORDER = [
  { scheduledAt: 'desc' },
  { createdAt: 'desc' },
  { id: 'desc' },
] as const satisfies Prisma.BookingOrderByWithRelationInput[];

// The page and the total come from the same transaction, and both are computed by the database.
export async function listBookings(
  user: { id: string; role: Role },
  query: ListBookingsQuery,
): Promise<BookingsPage> {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where: Prisma.BookingWhereInput = {
    ...ownBookings(user),
    ...(query.status ? { status: query.status } : {}),
  };

  const [rows, total] = await prisma.$transaction([
    prisma.booking.findMany({
      where,
      select: bookingSelect,
      orderBy: [...ORDER],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.booking.count({ where }),
  ]);

  return { items: rows.map(serializeBooking), page, limit, total };
}
