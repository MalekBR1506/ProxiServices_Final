import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { unreadMessages } from './unread';
import { visibleTo } from './visible';

// The conversations inbox (docs/api-contract.md, "Conversations").

// The most conversations one answer holds.
export const CONVERSATIONS_MAX = 100;
// The most characters of the last message one row carries (the app shows one line).
export const PREVIEW_MAX = 120;

type Trade = { nameFr: string; nameAr: string; nameEn: string };

export type Conversation = {
  bookingId: string;
  name: string;
  serviceTitle: string | null;
  trade: Trade | null;
  lastMessage: { text: string; mine: boolean; createdAt: string };
  unreadCount: number;
};

const tradeSelect = { nameFr: true, nameAr: true, nameEn: true } as const;

// Cuts by character, so an emoji is never split in two.
function preview(text: string): string {
  return Array.from(text).slice(0, PREVIEW_MAX).join('');
}

// One conversation per booking of the caller that has at least one message, the latest message first.
// `name` is the other party. The trade is the one of the booked service, else the first one of the
// provider.
export async function listConversations(user: { id: string; role: Role }): Promise<Conversation[]> {
  const latest = await prisma.bookingMessage.groupBy({
    by: ['bookingId'],
    where: { booking: ownBookings(user), AND: [visibleTo(user.id)] },
    _max: { createdAt: true },
    orderBy: [{ _max: { createdAt: 'desc' } }, { bookingId: 'asc' }],
    take: CONVERSATIONS_MAX,
  });
  const bookings = await prisma.booking.findMany({
    where: { id: { in: latest.map((row) => row.bookingId) }, ...ownBookings(user) },
    select: {
      id: true,
      client: { select: { name: true } },
      provider: {
        select: {
          user: { select: { name: true } },
          categories: { select: tradeSelect, orderBy: { slug: 'asc' }, take: 1 },
        },
      },
      service: { select: { title: true, category: { select: tradeSelect } } },
      messages: {
        where: visibleTo(user.id),
        select: { text: true, senderId: true, createdAt: true },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        take: 1,
      },
    },
  });
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  const unread = new Map(
    (await unreadMessages(user)).map((row) => [row.bookingId, row.count] as const),
  );

  return latest.flatMap(({ bookingId }) => {
    const booking = byId.get(bookingId);
    const last = booking?.messages[0];
    if (!booking || !last) return [];
    const other = user.role === 'PROVIDER' ? booking.client : booking.provider.user;
    return [
      {
        bookingId,
        name: other.name,
        serviceTitle: booking.service?.title ?? null,
        trade: booking.service?.category ?? booking.provider.categories[0] ?? null,
        lastMessage: {
          text: preview(last.text),
          mine: last.senderId === user.id,
          createdAt: last.createdAt.toISOString(),
        },
        unreadCount: unread.get(bookingId) ?? 0,
      },
    ];
  });
}
