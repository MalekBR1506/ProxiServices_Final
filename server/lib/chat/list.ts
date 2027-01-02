import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { isBlockedSender } from './block';
import { chatScope, findConversation } from './conversation';
import { canSendMessages, messageSelect, serializeMessage, type MessageObject } from './serialize';

// Reading the chat of a booking (docs/api-contract.md, "List the messages of a booking").

// The most messages one answer holds.
export const MESSAGES_MAX = 200;

export type ListMessagesResult =
  | { kind: 'found'; items: MessageObject[]; canSend: boolean; blocked: boolean }
  | { kind: 'not-found' }
  | { kind: 'unknown-after' };

// Oldest first. Without `after`: the latest MESSAGES_MAX. With `after` (the id of the last message the
// app has): only the newer ones. The id breaks a tie between two messages of the same moment, so a
// message is neither repeated nor skipped. The history stays readable whatever the status. The chat of a
// booking shows the whole conversation of its client and provider (R36): the messages of their other
// bookings too. `canSend` still follows the status of THIS booking.
export async function listMessages(
  user: { id: string; role: Role },
  bookingId: string,
  after: string | undefined,
): Promise<ListMessagesResult> {
  const booking = await prisma.booking.findFirst({
    where: { id: bookingId, ...ownBookings(user) },
    select: { status: true, clientId: true, providerId: true },
  });
  if (!booking) return { kind: 'not-found' };
  const conversation = await findConversation(prisma, {
    clientId: booking.clientId,
    providerId: booking.providerId,
  });
  // `blocked`: the provider blocked the client (R36). A blocked client can not send.
  const blocked = conversation !== null && conversation.blockedAt !== null;
  const canSend =
    canSendMessages(booking.status) && !isBlockedSender(conversation, booking.clientId, user.id);
  const scope = chatScope(bookingId, conversation);

  if (after === undefined) {
    const latest = await prisma.bookingMessage.findMany({
      where: scope,
      select: messageSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MESSAGES_MAX,
    });
    return { kind: 'found', items: latest.reverse().map(serializeMessage), canSend, blocked };
  }

  // The message must be one of this chat: an id of another chat tells nothing.
  const last = await prisma.bookingMessage.findFirst({
    where: { id: after, ...scope },
    select: { id: true, createdAt: true },
  });
  if (!last) return { kind: 'unknown-after' };

  const rows = await prisma.bookingMessage.findMany({
    where: {
      ...scope,
      OR: [
        { createdAt: { gt: last.createdAt } },
        { createdAt: last.createdAt, id: { gt: last.id } },
      ],
    },
    select: messageSelect,
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    take: MESSAGES_MAX,
  });
  return { kind: 'found', items: rows.map(serializeMessage), canSend, blocked };
}
