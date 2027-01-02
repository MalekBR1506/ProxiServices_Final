import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

import { ensureConversation } from './conversation';

// A provider blocks a client from the chat (R36, docs/api-contract.md "Block a client from the chat").
// The block is on the conversation of the two people, so it covers all their bookings. A blocked client
// can still read the messages but can not send new ones. Nothing else changes: the bookings, the
// messages and the notifications stay as they are. No text is stored with a block. To report the client
// too, the app also calls POST /api/reports with the booking.

export type BlockResult = { kind: 'done'; blocked: boolean } | { kind: 'not-found' };

// The booking is found with BOTH its id and the ownership filter of the caller, so only the provider of
// the booking gets past it (the route only lets providers in): a booking of somebody else is "not
// found". Blocking twice keeps the first date; unblocking a client who is not blocked changes nothing.
export function setClientBlocked(
  user: { id: string; role: Role },
  bookingId: string,
  blocked: boolean,
): Promise<BlockResult> {
  return prisma.$transaction(async (tx): Promise<BlockResult> => {
    const own = await tx.booking.findFirst({
      where: { id: bookingId, ...ownBookings(user) },
      select: { clientId: true, providerId: true },
    });
    if (!own) return { kind: 'not-found' };

    const conversation = await ensureConversation(tx, {
      clientId: own.clientId,
      providerId: own.providerId,
    });
    if ((conversation.blockedAt !== null) !== blocked) {
      await tx.directConversation.update({
        where: { id: conversation.id },
        data: { blockedAt: blocked ? new Date() : null },
      });
    }
    return { kind: 'done', blocked };
  });
}

// True when the one who writes is the client of a conversation that the provider blocked.
export function isBlockedSender(
  conversation: { blockedAt: Date | null } | null,
  clientId: string,
  senderId: string,
): boolean {
  return conversation !== null && conversation.blockedAt !== null && senderId === clientId;
}
