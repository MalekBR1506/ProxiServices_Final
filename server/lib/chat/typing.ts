import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { canSendMessages } from './serialize';

// "En train d'écrire…" (docs/api-contract.md, "Typing"). The app sends a light ping while its user
// types, and the list of the messages says if the other party is typing.

// How long one ping counts. The app pings at most every 3 seconds, so it stays on while typing goes on.
export const TYPING_TTL_MS = 5_000;

// Until when each user of a booking is typing. In memory, per server instance, like lib/rate-limit.ts:
// nothing is lost if it restarts, and with several instances the label can sometimes be missed.
const typing = new Map<string, Map<string, number>>();

export function setTyping(bookingId: string, userId: string, now = Date.now()): void {
  // The entries that ran out are removed here, so the map does not grow for ever.
  for (const [booking, users] of typing) {
    for (const [user, until] of users) if (until <= now) users.delete(user);
    if (users.size === 0) typing.delete(booking);
  }
  const users = typing.get(bookingId) ?? new Map<string, number>();
  users.set(userId, now + TYPING_TTL_MS);
  typing.set(bookingId, users);
}

// Their message was sent: they are not typing it any more.
export function clearTyping(bookingId: string, userId: string): void {
  typing.get(bookingId)?.delete(userId);
}

// Is somebody else than `userId` typing in the chat of this booking?
export function isOtherTyping(bookingId: string, userId: string, now = Date.now()): boolean {
  return [...(typing.get(bookingId) ?? [])].some(([user, until]) => user !== userId && until > now);
}

export function resetTyping(): void {
  typing.clear();
}

// A ping of the caller: only for the two parties of the booking, and only while messages can be sent.
export async function pingTyping(
  user: { id: string; role: Role },
  bookingId: string,
): Promise<'ok' | 'not-found' | 'closed'> {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, ...ownBookings(user) },
    select: { status: true },
  });
  if (!booking) return 'not-found';
  if (!canSendMessages(booking.status)) return 'closed';
  setTyping(bookingId, user.id);
  return 'ok';
}
