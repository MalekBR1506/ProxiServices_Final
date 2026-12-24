import { ChatMessageFlag } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { MAX_HISTORY_MESSAGES, type ChatHistoryMessage } from './prompt';
import type { MessageFlag } from './types';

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

// A new conversation of this user, with their first message, in one write. Returns the id of the
// conversation and the id of that message (the route needs it to flag the message).
export async function startConversation(
  userId: string,
  content: string,
): Promise<{ conversationId: string; messageId: string }> {
  const conversation = await prisma.chatConversation.create({
    data: { userId, messages: { create: { role: 'USER', content } } },
    select: { id: true, messages: { select: { id: true } } },
  });
  return { conversationId: conversation.id, messageId: conversation.messages[0].id };
}

export async function addMessage(
  conversationId: string,
  role: ChatHistoryMessage['role'],
  content: string,
): Promise<string> {
  const message = await prisma.chatMessage.create({
    data: { conversationId, role, content },
    select: { id: true },
  });
  return message.id;
}

// The model answers with lowercase words; the database column is the enum ChatMessageFlag.
const FLAG_OF: Record<MessageFlag, ChatMessageFlag> = {
  off_topic: ChatMessageFlag.OFF_TOPIC,
  abusive: ChatMessageFlag.ABUSIVE,
  harmful: ChatMessageFlag.HARMFUL,
};

// Marks a message of the client that the model judged not ok (off_topic, abusive or harmful), so an
// admin can find it (M20). A normal message keeps flag null: the route does not call this for it.
export async function flagMessage(messageId: string, flag: MessageFlag): Promise<void> {
  await prisma.chatMessage.update({ where: { id: messageId }, data: { flag: FLAG_OF[flag] } });
}
