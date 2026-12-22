import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { visibleTo } from './visible';

// Counting the unread messages (docs/api-contract.md, "Unread messages per booking").

export type UnreadMessages = { bookingId: string; count: number };

// The messages the other party wrote and the caller did not read yet, per booking of the caller.
export async function unreadMessages(user: { id: string; role: Role }): Promise<UnreadMessages[]> {
  const rows = await prisma.bookingMessage.groupBy({
    by: ['bookingId'],
    where: {
      readAt: null,
      senderId: { not: user.id },
      booking: ownBookings(user),
      AND: [visibleTo(user.id)],
    },
    _count: { _all: true },
    orderBy: { bookingId: 'asc' },
  });
  return rows.map((row) => ({ bookingId: row.bookingId, count: row._count._all }));
}
