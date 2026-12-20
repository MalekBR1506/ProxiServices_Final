import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

// The conversations inbox (docs/api-contract.md, "Conversations").

// The most conversations one answer holds.
export const CONVERSATIONS_MAX = 100;

export type Conversation = { bookingId: string; name: string; lastMessageAt: string };

// One conversation per booking of the caller that has at least one message, the latest message first.
// `name` is the other party.
export async function listConversations(user: { id: string; role: Role }): Promise<Conversation[]> {
  const latest = await prisma.bookingMessage.groupBy({
    by: ['bookingId'],
    where: { booking: ownBookings(user) },
    _max: { createdAt: true },
    orderBy: [{ _max: { createdAt: 'desc' } }, { bookingId: 'asc' }],
    take: CONVERSATIONS_MAX,
  });
  const bookings = await prisma.booking.findMany({
    where: { id: { in: latest.map((row) => row.bookingId) }, ...ownBookings(user) },
    select: {
      id: true,
      client: { select: { name: true } },
      provider: { select: { user: { select: { name: true } } } },
    },
  });
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));

  return latest.flatMap(({ bookingId, _max }) => {
    const booking = byId.get(bookingId);
    if (!booking || !_max.createdAt) return [];
    const other = user.role === 'PROVIDER' ? booking.client : booking.provider.user;
    return [{ bookingId, name: other.name, lastMessageAt: _max.createdAt.toISOString() }];
  });
}
