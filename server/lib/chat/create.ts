import type { BookingStatus, Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { notifyMessageReceived } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';

import { canSendMessages, messageSelect, serializeMessage, type MessageObject } from './serialize';

// Sending a message in the chat of a booking (docs/api-contract.md, "Send a message").

// What a message holds: a text, or a sound that was already stored (lib/chat/voice.ts).
export type MessageContent = { text: string } | { audioUrl: string; audioMs: number };

export type CreateMessageResult =
  { kind: 'created'; message: MessageObject } | { kind: 'not-found' } | { kind: 'closed' };

// In ONE transaction: the booking is read with the ownership filter (a booking that is not the
// caller's is "not found"), then its row is locked and its status read again, so a message can not be
// written while the booking is being cancelled or completed. The sender is always the logged-in user.
// The notification of the other party is saved with the message.
export function createMessage(
  user: { id: string; role: Role },
  bookingId: string,
  content: MessageContent,
): Promise<CreateMessageResult> {
  return prisma.$transaction(
    async (tx): Promise<CreateMessageResult> => {
      const own = await tx.booking.findFirst({
        where: { id: bookingId, ...ownBookings(user) },
        select: {
          id: true,
          clientId: true,
          client: { select: { name: true } },
          provider: { select: { userId: true, user: { select: { name: true } } } },
        },
      });
      if (!own) return { kind: 'not-found' };

      const locked = await tx.$queryRaw<{ status: BookingStatus }[]>`
        SELECT status FROM bookings WHERE id = ${bookingId} FOR UPDATE`;
      if (!locked[0] || !canSendMessages(locked[0].status)) return { kind: 'closed' };

      const row = await tx.bookingMessage.create({
        data:
          'text' in content
            ? { bookingId, senderId: user.id, text: content.text }
            : {
                bookingId,
                senderId: user.id,
                text: '',
                audioUrl: content.audioUrl,
                audioMs: content.audioMs,
              },
        select: messageSelect,
      });
      await notifyMessageReceived(tx, own, user.id);
      return { kind: 'created', message: serializeMessage(row) };
    },
    { isolationLevel: 'ReadCommitted' },
  );
}
