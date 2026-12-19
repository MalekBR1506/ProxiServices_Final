import type { Prisma } from '@/app/generated/prisma/client';
import { notifyBookingExpired } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';

// A request that the provider does not answer expires, so a client never waits forever
// (docs/bookings.md, "Expiry"). There is no scheduled job: the routes that read or answer bookings
// call expireRequests first.

const HOUR = 60 * 60 * 1000;

// How long the provider has to answer.
export const ANSWER_DELAY = 24 * HOUR;
// A request still waiting this close to the visit expires, even before the 24 hours.
export const VISIT_MARGIN = 2 * HOUR;

// The moment a PENDING request expires: 24 h after it was sent, or 2 h before the visit, whichever
// comes first. A request sent less than 2 h before the visit would be expired as soon as it is
// created: it stays open until the time of the visit instead.
export function expiresAt(createdAt: Date, scheduledAt: Date): Date {
  const visit = scheduledAt.getTime();
  const beforeVisit = visit - createdAt.getTime() > VISIT_MARGIN ? visit - VISIT_MARGIN : visit;
  return new Date(Math.min(createdAt.getTime() + ANSWER_DELAY, beforeVisit));
}

const select = {
  id: true,
  createdAt: true,
  scheduledAt: true,
  clientId: true,
  client: { select: { name: true } },
  provider: { select: { userId: true, user: { select: { name: true } } } },
} satisfies Prisma.BookingSelect;

// Expires the requests in `where` that are due, and tells their clients. The update only matches a
// booking that is still PENDING, so a request that was answered in between is left alone, and two
// reads at the same moment send one notification.
export async function expireRequests(
  where: Prisma.BookingWhereInput,
  now: Date = new Date(),
): Promise<void> {
  const candidates = await prisma.booking.findMany({
    where: {
      AND: [
        where,
        { status: 'PENDING' },
        {
          OR: [
            { createdAt: { lte: new Date(now.getTime() - ANSWER_DELAY) } },
            { scheduledAt: { lte: new Date(now.getTime() + VISIT_MARGIN) } },
          ],
        },
      ],
    },
    select,
  });

  for (const booking of candidates) {
    if (expiresAt(booking.createdAt, booking.scheduledAt) > now) continue;
    await prisma.$transaction(async (tx) => {
      const changed = await tx.booking.updateMany({
        where: { id: booking.id, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      if (changed.count > 0) await notifyBookingExpired(tx, booking);
    });
  }
}
