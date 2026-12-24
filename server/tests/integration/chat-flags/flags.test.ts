import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as listGET } from '@/app/api/admin/chat-flags/route';
import { PATCH as reviewPATCH } from '@/app/api/admin/chat-flags/[id]/route';
import { POST as chatPOST } from '@/app/api/chat/route';
import { POST as flagPOST } from '@/app/api/chat/flags/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The flags of the answers of the chatbot against the real test database (npm run test:integration).

beforeEach(resetDb);
afterAll(disconnectDb);

async function tokenOf(role: 'CLIENT' | 'PROVIDER' | 'ADMIN', name = 'Leila Karoui') {
  const { user } = await createUser({ role, name });
  return { user, token: await signToken({ userId: user.id, role }) };
}

// A conversation of the user with one question and its answer.
async function conversationOf(userId: string, answer = 'Voici des plombiers.') {
  const conversation = await prisma.chatConversation.create({ data: { userId } });
  const question = await prisma.chatMessage.create({
    data: {
      conversationId: conversation.id,
      role: 'USER',
      content: 'Fuite fel robinet',
      createdAt: new Date('2026-12-23T09:00:00.000Z'),
    },
  });
  const reply = await prisma.chatMessage.create({
    data: {
      conversationId: conversation.id,
      role: 'ASSISTANT',
      content: answer,
      createdAt: new Date('2026-12-23T09:00:01.000Z'),
    },
  });
  return { conversation, question, reply };
}

function flag(token: string | undefined, body: unknown) {
  return flagPOST(
    new Request('http://localhost/api/chat/flags', {
      method: 'POST',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
  );
}

function list(token: string | undefined, query = '') {
  return listGET(
    new Request(`http://localhost/api/admin/chat-flags${query}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
}

function review(token: string | undefined, id: string, body: unknown) {
  return reviewPATCH(
    new Request(`http://localhost/api/admin/chat-flags/${id}`, {
      method: 'PATCH',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe('POST /api/chat/flags', () => {
  it('flags an answer by its id, for any logged-in role', async () => {
    for (const role of ['CLIENT', 'PROVIDER', 'ADMIN'] as const) {
      const { user, token } = await tokenOf(role);
      const { reply } = await conversationOf(user.id);

      const response = await flag(token, {
        messageId: reply.id,
        reason: 'WRONG_TRADE',
        comment: 'Pas un plombier',
      });
      const body = await response.json();

      expect(response.status).toBe(201);
      expect(body.flag).toMatchObject({
        messageId: reply.id,
        reason: 'WRONG_TRADE',
        comment: 'Pas un plombier',
        status: 'OPEN',
      });
      expect(body.flag).not.toHaveProperty('userId');
    }
    expect(await prisma.chatFlag.count()).toBe(3);
  });

  it('flags an answer by its text', async () => {
    const { user, token } = await tokenOf('CLIENT');
    const { reply } = await conversationOf(user.id, 'Hethom el plombiers.');

    const response = await flag(token, {
      answer: 'Hethom el plombiers.',
      reason: 'WRONG_LANGUAGE',
    });

    expect(response.status).toBe(201);
    expect((await response.json()).flag.messageId).toBe(reply.id);
  });

  it('keeps one flag for each user and each answer (409), and lets another answer with the same text be flagged', async () => {
    const { user, token } = await tokenOf('CLIENT');
    const first = await conversationOf(user.id, 'Pareil');
    const second = await conversationOf(user.id, 'Pareil');

    expect((await flag(token, { messageId: first.reply.id, reason: 'RUDE' })).status).toBe(201);
    const again = await flag(token, { messageId: first.reply.id, reason: 'OTHER' });
    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('ALREADY_FLAGGED');

    // By text: the first answer is taken, so the next call flags the second one, then nothing is left.
    expect((await flag(token, { answer: 'Pareil', reason: 'RUDE' })).status).toBe(201);
    expect((await flag(token, { answer: 'Pareil', reason: 'RUDE' })).status).toBe(409);
    expect(await prisma.chatFlag.count()).toBe(2);
    expect(second.reply.id).toBeTruthy();
  });

  it('lets two users flag the same text of their own conversations', async () => {
    const one = await tokenOf('CLIENT', 'Un');
    const two = await tokenOf('CLIENT', 'Deux');
    await conversationOf(one.user.id, 'Meme texte');
    await conversationOf(two.user.id, 'Meme texte');

    expect((await flag(one.token, { answer: 'Meme texte', reason: 'OTHER' })).status).toBe(201);
    expect((await flag(two.token, { answer: 'Meme texte', reason: 'OTHER' })).status).toBe(201);
  });

  it('answers 404 for the answer of somebody else, a message of the client, and an unknown id', async () => {
    const owner = await tokenOf('CLIENT', 'Owner');
    const other = await tokenOf('CLIENT', 'Other');
    const { reply, question } = await conversationOf(owner.user.id);

    expect((await flag(other.token, { messageId: reply.id, reason: 'RUDE' })).status).toBe(404);
    expect(
      (await flag(other.token, { answer: 'Voici des plombiers.', reason: 'RUDE' })).status,
    ).toBe(404);
    expect((await flag(owner.token, { messageId: question.id, reason: 'RUDE' })).status).toBe(404);
    expect((await flag(owner.token, { messageId: 'nope', reason: 'RUDE' })).status).toBe(404);
    expect(await prisma.chatFlag.count()).toBe(0);
  });

  it('answers 401 without a token and 400 for a bad body', async () => {
    const { user, token } = await tokenOf('CLIENT');
    const { reply } = await conversationOf(user.id);

    expect((await flag(undefined, { messageId: reply.id, reason: 'RUDE' })).status).toBe(401);
    for (const body of [
      {},
      { reason: 'RUDE' },
      { messageId: reply.id },
      { messageId: reply.id, reason: 'SPAM' },
      { messageId: reply.id, reason: 'RUDE', comment: 'a'.repeat(301) },
      { messageId: reply.id, answer: 'x', reason: 'RUDE' },
    ]) {
      expect((await flag(token, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await prisma.chatFlag.count()).toBe(0);
  });
});

describe('flagging the answer of the chat with its messageId', () => {
  it('flags the answer that POST /api/chat just gave, by the messageId of that answer', async () => {
    const { user, token } = await tokenOf('CLIENT');
    const chat = await chatPOST(
      new Request('http://localhost/api/chat', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Bonjour' }),
      }),
    );
    const answer = await chat.json();
    expect(chat.status).toBe(200);
    expect(typeof answer.messageId).toBe('string');

    const response = await flag(token, { messageId: answer.messageId, reason: 'WRONG_LANGUAGE' });

    expect(response.status).toBe(201);
    const saved = await prisma.chatMessage.findUniqueOrThrow({ where: { id: answer.messageId } });
    expect(saved).toMatchObject({ role: 'ASSISTANT', content: answer.reply });
    expect(await prisma.chatFlag.count({ where: { userId: user.id, messageId: saved.id } })).toBe(
      1,
    );
  });
});

describe('GET /api/admin/chat-flags', () => {
  async function seed() {
    const a = await tokenOf('CLIENT', 'Ali');
    const b = await tokenOf('CLIENT', 'Bilel');
    const one = await conversationOf(a.user.id, 'Reponse 1');
    const two = await conversationOf(b.user.id, 'Reponse 2');
    const three = await conversationOf(b.user.id, 'Reponse 3');
    const f1 = await prisma.chatFlag.create({
      data: {
        userId: a.user.id,
        messageId: one.reply.id,
        reason: 'WRONG_TRADE',
        createdAt: new Date('2026-12-23T10:00:00.000Z'),
      },
    });
    const f2 = await prisma.chatFlag.create({
      data: {
        userId: b.user.id,
        messageId: two.reply.id,
        reason: 'RUDE',
        createdAt: new Date('2026-12-23T11:00:00.000Z'),
      },
    });
    const f3 = await prisma.chatFlag.create({
      data: {
        userId: b.user.id,
        messageId: three.reply.id,
        reason: 'RUDE',
        status: 'REVIEWED',
        createdAt: new Date('2026-12-23T12:00:00.000Z'),
      },
    });
    return { f1, f2, f3 };
  }

  it('is for admins only', async () => {
    expect((await list(undefined)).status).toBe(401);
    for (const role of ['CLIENT', 'PROVIDER'] as const) {
      expect((await list((await tokenOf(role)).token)).status).toBe(403);
    }
  });

  it('lists the newest first, with the answer, its question, the author and the counts', async () => {
    const { f1, f2, f3 } = await seed();
    const admin = await tokenOf('ADMIN', 'Admin');

    const response = await list(admin.token);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([f3.id, f2.id, f1.id]);
    expect(body.items[2]).toMatchObject({
      reason: 'WRONG_TRADE',
      status: 'OPEN',
      user: { name: 'Ali' },
      message: { answer: 'Reponse 1', question: 'Fuite fel robinet' },
    });
    expect(body).toMatchObject({ total: 3, page: 1, counts: { OPEN: 2, REVIEWED: 1 } });
    expect(JSON.stringify(body)).not.toContain('@');
  });

  it('filters by reason and by status, and refuses a bad filter', async () => {
    const { f2 } = await seed();
    const admin = await tokenOf('ADMIN', 'Admin');

    const rude = await (await list(admin.token, '?reason=RUDE')).json();
    expect(rude.total).toBe(2);
    expect(rude.counts).toEqual({ OPEN: 1, REVIEWED: 1 });

    const open = await (await list(admin.token, '?reason=RUDE&status=OPEN')).json();
    expect(open.items.map((item: { id: string }) => item.id)).toEqual([f2.id]);

    expect((await list(admin.token, '?reason=NOPE')).status).toBe(400);
    expect((await list(admin.token, '?status=NOPE')).status).toBe(400);
  });
});

describe('PATCH /api/admin/chat-flags/[id]', () => {
  it('marks a flag REVIEWED with a note and writes the admin log in the same change', async () => {
    const client = await tokenOf('CLIENT');
    const admin = await tokenOf('ADMIN', 'Admin');
    const { reply } = await conversationOf(client.user.id);
    const created = await prisma.chatFlag.create({
      data: { userId: client.user.id, messageId: reply.id, reason: 'OTHER' },
    });

    const response = await review(admin.token, created.id, {
      status: 'REVIEWED',
      adminNote: 'Vu, on corrige',
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.flag).toMatchObject({
      id: created.id,
      status: 'REVIEWED',
      adminNote: 'Vu, on corrige',
    });
    expect(body.flag.reviewedAt).toBeTruthy();
    const logs = await prisma.adminAction.findMany();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      adminId: admin.user.id,
      action: 'CHAT_FLAG_REVIEWED',
      targetType: 'CHAT_MESSAGE',
      targetId: reply.id,
    });
    expect(logs[0].note).toContain('Vu, on corrige');
  });

  it('answers 409 for a flag that is already reviewed, and logs nothing more', async () => {
    const client = await tokenOf('CLIENT');
    const admin = await tokenOf('ADMIN', 'Admin');
    const { reply } = await conversationOf(client.user.id);
    const created = await prisma.chatFlag.create({
      data: { userId: client.user.id, messageId: reply.id, reason: 'OTHER' },
    });

    expect((await review(admin.token, created.id, { status: 'REVIEWED' })).status).toBe(200);
    const again = await review(admin.token, created.id, { status: 'REVIEWED' });

    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('INVALID_TRANSITION');
    expect(await prisma.adminAction.count()).toBe(1);
  });

  it('answers 404, 400, 401 and 403 as the other admin routes', async () => {
    const client = await tokenOf('CLIENT');
    const admin = await tokenOf('ADMIN', 'Admin');
    const { reply } = await conversationOf(client.user.id);
    const created = await prisma.chatFlag.create({
      data: { userId: client.user.id, messageId: reply.id, reason: 'OTHER' },
    });

    expect((await review(admin.token, 'unknown', { status: 'REVIEWED' })).status).toBe(404);
    expect((await review(admin.token, created.id, { status: 'OPEN' })).status).toBe(400);
    expect((await review(admin.token, created.id, {})).status).toBe(400);
    expect((await review(undefined, created.id, { status: 'REVIEWED' })).status).toBe(401);
    expect((await review(client.token, created.id, { status: 'REVIEWED' })).status).toBe(403);
    expect(await prisma.adminAction.count()).toBe(0);
    expect((await prisma.chatFlag.findUnique({ where: { id: created.id } }))?.status).toBe('OPEN');
  });
});
