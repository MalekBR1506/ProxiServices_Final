import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { canSendMessages, messageSelect, serializeMessage, type MessageObject } from './serialize';
import { visibleTo } from './visible';

// Reading the chat of a booking (docs/api-contract.md, "List the messages of a booking").

// The most messages one answer holds.
export const MESSAGES_MAX = 200;

// The latest message of the caller that the other party has read, and when.
export type LastSeen = { id: string; readAt: string };

export type ListMessagesResult =
  | { kind: 'found'; items: MessageObject[]; canSend: boolean; lastSeen: LastSeen | null }
  | { kind: 'not-found' }
  | { kind: 'unknown-after' };

// Asked on every call: with `after` the app only gets the newer messages, so it would never learn that
// an older one has been read since.
async function lastSeenMessage(bookingId: string, senderId: string): Promise<LastSeen | null> {
  const row = await prisma.bookingMessage.findFirst({
    where: { bookingId, senderId, readAt: { not: null }, AND: [visibleTo(senderId)] },
    select: { id: true, readAt: true },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return row?.readAt ? { id: row.id, readAt: row.readAt.toISOString() } : null;
}

// Oldest first. Without `after`: the latest MESSAGES_MAX. With `after` (the id of the last message the
// app has): only the newer ones. The id breaks a tie between two messages of the same moment, so a
// message is neither repeated nor skipped. The history stays readable whatever the status.
export async function listMessages(
  user: { id: string; role: Role },
  bookingId: string,
  after: string | undefined,
): Promise<ListMessagesResult> {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, ...ownBookings(user) },
    select: { status: true },
  });
  if (!booking) return { kind: 'not-found' };
  const canSend = canSendMessages(booking.status);

  if (after === undefined) {
    const latest = await prisma.bookingMessage.findMany({
      where: { bookingId, AND: [visibleTo(user.id)] },
      select: messageSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGES_MAX,
    });
    const lastSeen = await lastSeenMessage(bookingId, user.id);
    return {
      kind: 'found',
      items: latest.reverse().map((row) => serializeMessage(row, user.id)),
      canSend,
      lastSeen,
    };
  }

  // The message must be one of this booking: an id of another chat tells nothing.
  const last = await prisma.bookingMessage.findFirst({
    where: { id: after, bookingId },
    select: { id: true, createdAt: true },
  });
  if (!last) return { kind: 'unknown-after' };

  const rows = await prisma.bookingMessage.findMany({
    where: {
      bookingId,
      AND: [visibleTo(user.id)],
      OR: [
        { createdAt: { gt: last.createdAt } },
        { createdAt: last.createdAt, id: { gt: last.id } },
      ],
    },
    select: messageSelect,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: MESSAGES_MAX,
  });
  const lastSeen = await lastSeenMessage(bookingId, user.id);
  return {
    kind: 'found',
    items: rows.map((row) => serializeMessage(row, user.id)),
    canSend,
    lastSeen,
  };
}
