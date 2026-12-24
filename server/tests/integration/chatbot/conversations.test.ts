import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import {
  addMessage,
  flagMessage,
  loadHistory,
  ownsConversation,
  startConversation,
} from '@/lib/chatbot/conversations';
import { MAX_HISTORY_MESSAGES } from '@/lib/chatbot/prompt';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The chatbot conversations against the real test database.

beforeEach(resetDb);
afterAll(disconnectDb);

describe('conversations', () => {
  it('a conversation belongs to its user only, and an unknown id looks the same', async () => {
    const { user: owner } = await createUser();
    const { user: other } = await createUser();
    const { conversationId } = await startConversation(owner.id, 'fuite deau');

    expect(await ownsConversation(owner.id, conversationId)).toBe(true);
    expect(await ownsConversation(other.id, conversationId)).toBe(false);
    expect(await ownsConversation(owner.id, 'nope')).toBe(false);
  });

  it('startConversation saves the first message and returns both ids', async () => {
    const { user } = await createUser();

    const { conversationId, messageId } = await startConversation(user.id, 'bonjour');

    const message = await prisma.chatMessage.findUniqueOrThrow({ where: { id: messageId } });
    expect(message).toMatchObject({ conversationId, role: 'USER', content: 'bonjour', flag: null });
  });

  it('loadHistory gives the last messages, oldest first, and no more than the limit', async () => {
    const { user } = await createUser();
    const { conversationId } = await startConversation(user.id, 'm0');
    for (let i = 1; i <= MAX_HISTORY_MESSAGES + 4; i++) {
      await addMessage(conversationId, i % 2 === 0 ? 'USER' : 'ASSISTANT', `m${i}`);
    }

    const history = await loadHistory(conversationId);

    expect(history).toHaveLength(MAX_HISTORY_MESSAGES);
    expect(history[0].content).toBe('m5');
    expect(history.at(-1)?.content).toBe(`m${MAX_HISTORY_MESSAGES + 4}`);
    expect(Object.keys(history[0]).sort()).toEqual(['content', 'role']);
  });

  it('loadHistory of another conversation never mixes the messages', async () => {
    const { user } = await createUser();
    const a = await startConversation(user.id, 'in a');
    const b = await startConversation(user.id, 'in b');

    expect((await loadHistory(a.conversationId)).map((m) => m.content)).toEqual(['in a']);
    expect((await loadHistory(b.conversationId)).map((m) => m.content)).toEqual(['in b']);
  });

  it('flagMessage turns the word of the model into the column value', async () => {
    const { user } = await createUser();
    const { messageId } = await startConversation(user.id, 'x');

    for (const [flag, column] of [
      ['off_topic', 'OFF_TOPIC'],
      ['abusive', 'ABUSIVE'],
      ['harmful', 'HARMFUL'],
    ] as const) {
      await flagMessage(messageId, flag);
      const row = await prisma.chatMessage.findUniqueOrThrow({ where: { id: messageId } });
      expect(row.flag).toBe(column);
    }
  });
});
