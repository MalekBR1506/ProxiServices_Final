import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

// One conversation per client and provider (R36, docs/database.md "Conversations per client and
// provider"): every booking of the same two people shares it, so the chat of any of their bookings
// shows the whole history. Each message still keeps its own booking.

type Db = Prisma.TransactionClient | typeof prisma;

// The two people of a booking: its client (a user id) and its provider (a provider profile id).
export type Pair = { clientId: string; providerId: string };

export type ConversationRow = { id: string; blockedAt: Date | null };

const conversationSelect = { id: true, blockedAt: true } as const;

function isUniqueClash(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// The conversation of two people, or null when they never wrote and the migration made none (they had
// no booking yet when it ran). Reading never creates one.
export function findConversation(db: Db, pair: Pair): Promise<ConversationRow | null> {
  return db.directConversation.findUnique({
    where: { clientId_providerId: pair },
    select: conversationSelect,
  });
}

// The conversation of two people, made the first time one of them writes. Two first messages at the
// same moment both try to create it: the unique index keeps one, and the other request reads it.
export async function ensureConversation(db: Db, pair: Pair): Promise<ConversationRow> {
  const found = await findConversation(db, pair);
  if (found) return found;
  try {
    return await db.directConversation.create({ data: pair, select: conversationSelect });
  } catch (error) {
    if (!isUniqueClash(error)) throw error;
  }
  const made = await findConversation(db, pair);
  if (!made) throw new Error('The conversation of this client and provider could not be read.');
  return made;
}

// Which messages the chat of a booking shows: the whole conversation of its two people when there is
// one, otherwise (no message was ever written between them) the messages of the booking, which are none.
export function chatScope(
  bookingId: string,
  conversation: ConversationRow | null,
): { conversationId: string } | { bookingId: string } {
  return conversation ? { conversationId: conversation.id } : { bookingId };
}
