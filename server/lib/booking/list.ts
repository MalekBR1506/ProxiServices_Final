import type { Prisma, Role } from '@/app/generated/prisma/client';
import { clientBadgesFor } from '@/lib/badges/batch';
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

  const items = rows.map(serializeBooking);
  if (user.role !== 'PROVIDER') return { items, page, limit, total };

  // The provider also sees the badges of each client ("Client fiable"...), on the request cards. The
  // clients of the page in 5 grouped queries (lib/badges/batch.ts), never one query per booking.
  const badges = await clientBadgesFor(items.map((item) => item.client.id));
  return {
    items: items.map((item) => ({
      ...item,
      client: { ...item.client, badges: badges.get(item.client.id) ?? [] },
    })),
    page,
    limit,
    total,
  };
}
