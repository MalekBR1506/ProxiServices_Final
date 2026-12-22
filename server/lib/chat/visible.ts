import type { Prisma } from '@/app/generated/prisma/client';

// "Delete for me": a message is hidden for the person who deleted it, not for the other one. These are
// the messages this user still sees. Use it inside `AND`, next to the other conditions.
export function visibleTo(userId: string): Prisma.BookingMessageWhereInput {
  return {
    OR: [
      { senderId: userId, hiddenBySenderAt: null },
      { senderId: { not: userId }, hiddenByRecipientAt: null },
    ],
  };
}
