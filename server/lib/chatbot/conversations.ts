import { prisma } from '@/lib/prisma';

import { MAX_HISTORY_MESSAGES, type ChatHistoryMessage } from './prompt';

// Conversations and messages of the chatbot in the database (ChatConversation and ChatMessage of
// schema.prisma). The text stored is the text of the client AFTER the masking of phone numbers and
// e-mails (lib/chatbot/privacy.ts): the original text is never written anywhere.
//
// The date of the last message of a conversation is the `createdAt` of its last ChatMessage:
// `updatedAt` of the conversation is not kept up to date by the messages.

// Does this conversation exist AND belong to this user? A conversation of somebody else and a
// conversation that does not exist give the same answer on purpose: nobody can find out which ids exist.
export async function ownsConversation(userId: string, conversationId: string): Promise<boolean> {
  const conversation = await prisma.chatConversation.findFirst({
    where: { id: conversationId, userId },
    select: { id: true },
  });
  return conversation !== null;
}

// The last MAX_HISTORY_MESSAGES messages of the conversation, oldest first (the order the model reads
// them in). `id` breaks the tie between two messages saved in the same millisecond.
export async function loadHistory(conversationId: string): Promise<ChatHistoryMessage[]> {
  const latest = await prisma.chatMessage.findMany({
    where: { conversationId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: MAX_HISTORY_MESSAGES,
    select: { role: true, content: true },
  });
  return latest.reverse();
}

// A new conversation of this user, with their first message, in one write. Returns its id.
export async function startConversation(userId: string, content: string): Promise<string> {
  const conversation = await prisma.chatConversation.create({
    data: { userId, messages: { create: { role: 'USER', content } } },
    select: { id: true },
  });
  return conversation.id;
}

export async function addMessage(
  conversationId: string,
  role: ChatHistoryMessage['role'],
  content: string,
): Promise<void> {
  await prisma.chatMessage.create({ data: { conversationId, role, content } });
}
