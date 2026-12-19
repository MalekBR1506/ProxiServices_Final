import type { Prisma, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { DEFAULT_LIMIT, type ListBookingsQuery } from '@/lib/validation/booking';

import { ownBookings } from './access';
import { expireRequests } from './expire';
import { bookingSelect, serializeBooking, type BookingObject } from './serialize';

// Listing the bookings of the caller (docs/api-contract.md, "List my bookings").

export type BookingsPage = {
  items: BookingObject[];
  page: number;
  limit: number;
  total: number;
};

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

  // First, so that the page and the total show the requests as they are now.
  await expireRequests(ownBookings(user));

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
