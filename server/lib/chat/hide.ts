import type { Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';

// "Delete for me" (docs/api-contract.md, "Delete a message for me").

// false when the booking is not the caller's or the message is not one of it. The message stays in the
// database and the other party keeps it; deleting it again changes nothing.
export async function hideMessage(
  user: { id: string; role: Role },
  bookingId: string,
  messageId: string,
): Promise<boolean> {
  const message = await prisma.bookingMessage.findFirst({
    where: { id: messageId, bookingId, booking: ownBookings(user) },
    select: { senderId: true },
  });
  if (!message) return false;

  const column = message.senderId === user.id ? 'hiddenBySenderAt' : 'hiddenByRecipientAt';
  await prisma.bookingMessage.updateMany({
    where: { id: messageId, [column]: null },
    data: { [column]: new Date() },
  });
  return true;
}
