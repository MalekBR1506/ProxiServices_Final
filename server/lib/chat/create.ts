import type { BookingStatus, Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { notifyMessageReceived } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';

import { isBlockedSender } from './block';
import { ensureConversation } from './conversation';
import { canSendMessages, messageSelect, serializeMessage, type MessageObject } from './serialize';

// Sending a message in the chat of a booking (docs/api-contract.md, "Send a message").

export type CreateMessageResult =
  | { kind: 'created'; message: MessageObject }
  | { kind: 'not-found' }
  | { kind: 'closed' }
  | { kind: 'blocked' };

// In ONE transaction: the booking is read with the ownership filter (a booking that is not the
// caller's is "not found"), then its row is locked and its status read again, so a message can not be
// written while the booking is being cancelled or completed. The sender is always the logged-in user.
// The notification of the other party is saved with the message. The message joins the conversation
// of the client and the provider (R36), made on their first message.
export function createMessage(
  user: { id: string; role: Role },
  bookingId: string,
  text: string,
): Promise<CreateMessageResult> {
  return prisma.$transaction(
    async (tx): Promise<CreateMessageResult> => {
      const own = await tx.booking.findFirst({
        where: { id: bookingId, ...ownBookings(user) },
        select: {
          id: true,
          clientId: true,
          providerId: true,
          client: { select: { name: true } },
          provider: { select: { userId: true, user: { select: { name: true } } } },
        },
      });
      if (!own) return { kind: 'not-found' };

      const locked = await tx.$queryRaw<{ status: BookingStatus }[]>`
        SELECT status FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      if (!locked[0] || !canSendMessages(locked[0].status)) return { kind: 'closed' };

      const conversation = await ensureConversation(tx, {
        clientId: own.clientId,
        providerId: own.providerId,
      });
      // A client that the provider blocked can not write (R36); the provider still can.
      if (isBlockedSender(conversation, own.clientId, user.id)) return { kind: 'blocked' };
      const row = await tx.bookingMessage.create({
        data: { bookingId, senderId: user.id, text, conversationId: conversation.id },
        select: messageSelect,
      });
      await notifyMessageReceived(tx, own, user.id);
      return { kind: 'created', message: serializeMessage(row) };
    },
    { isolationLevel: 'ReadCommitted' },
  );
}
