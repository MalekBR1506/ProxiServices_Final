import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { chatScope, findConversation } from './conversation';

// Marking the chat of a booking as read (docs/api-contract.md, "Mark the messages as read").

const bookingIdOf = (data: unknown): unknown =>
  typeof data === 'object' && data !== null && 'bookingId' in data ? data.bookingId : undefined;

// null when the booking does not exist or is not the caller's. Only the messages of the OTHER party
// get a `readAt`; calling it again keeps the first one. The message notifications of this booking are
// marked too, so the bell does not keep counting what was just read. Answers how many messages were
// unread. The chat of a booking is the whole conversation of its client and provider (R36), so the
// messages and the message notifications of their other bookings are marked too.
export function markMessagesRead(
  user: { id: string; role: Role },
  bookingId: string,
): Promise<number | null> {
  return prisma.$transaction(async (tx) => {
    const own = await tx.booking.findFirst({
      where: { id: bookingId, ...ownBookings(user) },
      select: { id: true, clientId: true, providerId: true },
    });
    if (!own) return null;

    const pair = { clientId: own.clientId, providerId: own.providerId };
    const conversation = await findConversation(tx, pair);
    const readAt = new Date();
    const { count } = await tx.bookingMessage.updateMany({
      where: { ...chatScope(bookingId, conversation), senderId: { not: user.id }, readAt: null },
      data: { readAt },
    });

    // The booking of a notification is inside its JSON `data`: it is picked here.
    const unread = await tx.notification.findMany({
      where: { userId: user.id, type: 'MESSAGE_RECEIVED', readAt: null },
      select: { id: true, data: true },
    });
    const bookingIds = new Set([bookingId]);
    if (conversation) {
      const others = await tx.booking.findMany({ where: pair, select: { id: true } });
      for (const other of others) bookingIds.add(other.id);
    }
    const ids = unread
      .filter((row) => bookingIds.has(String(bookingIdOf(row.data))))
      .map((row) => row.id);
    if (ids.length > 0) {
      await tx.notification.updateMany({ where: { id: { in: ids } }, data: { readAt } });
    }
    return count;
  });
}
