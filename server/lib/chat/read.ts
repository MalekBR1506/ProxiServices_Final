import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

// Marking the chat of a booking as read (docs/api-contract.md, "Mark the messages as read").

const bookingIdOf = (data: unknown): unknown =>
  typeof data === 'object' && data !== null && 'bookingId' in data ? data.bookingId : undefined;

// null when the booking does not exist or is not the caller's. Only the messages of the OTHER party
// get a `readAt`; calling it again keeps the first one. The message notifications of this booking are
// marked too, so the bell does not keep counting what was just read. Answers how many messages were
// unread.
export function markMessagesRead(
  user: { id: string; role: Role },
  bookingId: string,
): Promise<number | null> {
  return prisma.$transaction(async (tx) => {
    const own = await tx.booking.findFirst({
      where: { id: bookingId, ...ownBookings(user) },
      select: { id: true },
    });
    if (!own) return null;

    const readAt = new Date();
    const { count } = await tx.bookingMessage.updateMany({
      where: { bookingId, senderId: { not: user.id }, readAt: null },
      data: { readAt },
    });

    // The booking of a notification is inside its JSON `data`: it is picked here.
    const unread = await tx.notification.findMany({
      where: { userId: user.id, type: 'MESSAGE_RECEIVED', readAt: null },
      select: { id: true, data: true },
    });
    const ids = unread.filter((row) => bookingIdOf(row.data) === bookingId).map((row) => row.id);
    if (ids.length > 0) {
      await tx.notification.updateMany({ where: { id: { in: ids } }, data: { readAt } });
    }
    return count;
  });
}
