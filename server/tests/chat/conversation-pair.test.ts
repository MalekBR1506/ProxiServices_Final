import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE as unblock, POST as block } from '@/app/api/bookings/[id]/chat/block/route';
import { POST as markRead } from '@/app/api/bookings/[id]/messages/read/route';
import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { signToken } from '@/lib/auth/session';
import { isBlockedSender } from '@/lib/chat/block';
import { chatScope, ensureConversation } from '@/lib/chat/conversation';

// One conversation per client and provider (R36), with no database: Prisma is replaced by a fake with
// in-memory users, provider profiles, bookings, conversations, messages and notifications. The fake
// applies the `where` it receives (ownership, the conversation or booking of a message, the unique
// index of a conversation), so the tests check what the routes ask for.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type UserRow = { id: string; name: string; role: Role };
type BookingRow = { id: string; status: string; clientId: string; providerId: string };
type ConversationRow = { id: string; clientId: string; providerId: string; blockedAt: Date | null };
type MessageRow = {
  id: string;
  bookingId: string;
  senderId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
  conversationId: string | null;
};
type NotificationRow = {
  id: string;
  userId: string;
  type: string;
  data: unknown;
  readAt: Date | null;
};
type Scope = { booking: { clientId: string; providerId: string } };
type MessageWhere = Scope & {
  id?: string;
  senderId?: { not: string };
  readAt?: null;
  OR?: [{ createdAt: { gt: Date } }, { createdAt: Date; id: { gt: string } }];
};

const { findUnique, db } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  db: {
    users: [] as UserRow[],
    profiles: [] as { id: string; userId: string }[],
    bookings: [] as BookingRow[],
    conversations: [] as ConversationRow[],
    messages: [] as MessageRow[],
    notifications: [] as NotificationRow[],
    tick: 0,
  },
}));

vi.mock('@/lib/prisma', () => {
  const userIdOf = (profileId: string) =>
    db.profiles.find((profile) => profile.id === profileId)?.userId ?? '';
  const nameOf = (userId: string) => db.users.find((user) => user.id === userId)?.name ?? '';
  const booking = {
    findFirst: async ({
      where,
    }: {
      where: { id: string; clientId?: string; provider?: { userId: string } };
    }) => {
      const found = db.bookings.find(
        (row) =>
          row.id === where.id &&
          (where.clientId === undefined || row.clientId === where.clientId) &&
          (where.provider === undefined || userIdOf(row.providerId) === where.provider.userId),
      );
      if (!found) return null;
      return {
        ...found,
        client: { name: nameOf(found.clientId) },
        provider: {
          userId: userIdOf(found.providerId),
          user: { name: nameOf(userIdOf(found.providerId)) },
        },
      };
    },
    findMany: async ({ where }: { where: { clientId: string; providerId: string } }) =>
      db.bookings
        .filter((row) => row.clientId === where.clientId && row.providerId === where.providerId)
        .map((row) => ({ id: row.id })),
  };
  const directConversation = {
    findUnique: async ({
      where,
    }: {
      where: { clientId_providerId: { clientId: string; providerId: string } };
    }) => {
      const key = where.clientId_providerId;
      const found = db.conversations.find(
        (row) => row.clientId === key.clientId && row.providerId === key.providerId,
      );
      return found ? { id: found.id, blockedAt: found.blockedAt } : null;
    },
    create: async ({ data }: { data: { clientId: string; providerId: string } }) => {
      const taken = db.conversations.some(
        (row) => row.clientId === data.clientId && row.providerId === data.providerId,
      );
      if (taken) throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
      const row = { id: `conversation-${db.conversations.length + 1}`, blockedAt: null, ...data };
      db.conversations.push(row);
      return { id: row.id, blockedAt: row.blockedAt };
    },
    update: async ({
      where,
      data,
    }: {
      where: { id: string };
      data: { blockedAt: Date | null };
    }) => {
      const row = db.conversations.find((item) => item.id === where.id)!;
      row.blockedAt = data.blockedAt;
      return row;
    },
  };
  // The messages of every booking of the pair, whatever their conversationId.
  const inScope = (row: MessageRow, where: Scope) => {
    const owner = db.bookings.find((item) => item.id === row.bookingId);
    return (
      owner !== undefined &&
      owner.clientId === where.booking.clientId &&
      owner.providerId === where.booking.providerId
    );
  };
  const matches = (row: MessageRow, where: MessageWhere) => {
    if (!inScope(row, where)) return false;
    if (where.id !== undefined && row.id !== where.id) return false;
    if (where.senderId !== undefined && row.senderId === where.senderId.not) return false;
    if (where.readAt === null && row.readAt !== null) return false;
    if (!where.OR) return true;
    const [later, same] = where.OR;
    return (
      row.createdAt > later.createdAt.gt ||
      (row.createdAt.getTime() === same.createdAt.getTime() && row.id > same.id.gt)
    );
  };
  const bookingMessage = {
    findMany: async ({
      where,
      orderBy,
      take,
    }: {
      where: MessageWhere;
      orderBy: { createdAt?: 'asc' | 'desc' }[];
      take: number;
    }) => {
      const sign = orderBy[0].createdAt === 'desc' ? -1 : 1;
      return db.messages
        .filter((row) => matches(row, where))
        .sort((a, b) => sign * (a.createdAt.getTime() - b.createdAt.getTime()))
        .slice(0, take);
    },
    findFirst: async ({ where }: { where: MessageWhere }) =>
      db.messages.find((row) => matches(row, where)) ?? null,
    create: async ({
      data,
    }: {
      data: Pick<MessageRow, 'bookingId' | 'senderId' | 'text' | 'conversationId'>;
    }) => {
      db.tick += 1;
      const row: MessageRow = {
        id: `msg-${String(db.tick).padStart(3, '0')}`,
        createdAt: new Date(Date.UTC(2027, 0, 2, 9, db.tick)),
        readAt: null,
        ...data,
      };
      db.messages.push(row);
      return row;
    },
    updateMany: async ({ where, data }: { where: MessageWhere; data: { readAt: Date } }) => {
      const hits = db.messages.filter((row) => matches(row, where));
      for (const row of hits) row.readAt = data.readAt;
      return { count: hits.length };
    },
  };
  const notification = {
    create: async ({ data }: { data: Omit<NotificationRow, 'id' | 'readAt'> }) => {
      const row = { id: `n-${db.notifications.length + 1}`, readAt: null, ...data };
      db.notifications.push(row);
      return row;
    },
    findMany: async ({ where }: { where: { userId: string; type: string } }) =>
      db.notifications.filter(
        (row) => row.userId === where.userId && row.type === where.type && row.readAt === null,
      ),
    updateMany: async ({
      where,
      data,
    }: {
      where: { id: { in: string[] } };
      data: { readAt: Date };
    }) => {
      const hits = db.notifications.filter((row) => where.id.in.includes(row.id));
      for (const row of hits) row.readAt = data.readAt;
      return { count: hits.length };
    },
  };
  const tx = {
    booking,
    bookingMessage,
    directConversation,
    notification,
    $queryRaw: async (_parts: TemplateStringsArray, id: string) => {
      const row = db.bookings.find((item) => item.id === id);
      return row ? [{ status: row.status }] : [];
    },
  };
  return {
    prisma: {
      user: { findUnique },
      ...tx,
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const SECRET = 'test-secret-for-conversation-pair-tests-0123456789ab';

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', role: 'PROVIDER' },
    { id: 'provider-user-2', name: 'Nour Ben Ali', role: 'PROVIDER' },
    { id: 'admin-1', name: 'Admin', role: 'ADMIN' },
  ];
  db.profiles = [
    { id: 'profile-1', userId: 'provider-user-1' },
    { id: 'profile-2', userId: 'provider-user-2' },
  ];
  db.bookings = [
    // Two bookings of the same client and provider, and one of the same client with another provider.
    { id: 'booking-1', status: 'COMPLETED', clientId: 'client-1', providerId: 'profile-1' },
    { id: 'booking-2', status: 'ACCEPTED', clientId: 'client-1', providerId: 'profile-1' },
    { id: 'booking-3', status: 'ACCEPTED', clientId: 'client-1', providerId: 'profile-2' },
    { id: 'booking-4', status: 'ACCEPTED', clientId: 'client-2', providerId: 'profile-1' },
  ];
  db.conversations = [];
  db.messages = [];
  db.notifications = [];
  db.tick = 0;
  findUnique.mockReset().mockImplementation(async ({ where }) => {
    const user = db.users.find((row) => row.id === where.id);
    if (!user) return null;
    const profile = db.profiles.find((row) => row.userId === user.id);
    return {
      ...user,
      email: `${user.id}@test.tn`,
      phone: null,
      deletedAt: null,
      providerProfile: profile ? { status: 'APPROVED' } : null,
    };
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const token = (userId: string, role: Role) => signToken({ userId, role });
const client1 = () => token('client-1', 'CLIENT');
const provider1 = () => token('provider-user-1', 'PROVIDER');
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const headers = async (auth: Promise<string>) => ({
  Authorization: `Bearer ${await auth}`,
  'Content-Type': 'application/json',
});

async function send(auth: Promise<string>, bookingId: string, text: string) {
  return POST(
    new Request(`http://localhost/api/bookings/${bookingId}/messages`, {
      method: 'POST',
      headers: await headers(auth),
      body: JSON.stringify({ text }),
    }),
    context(bookingId),
  );
}

async function list(auth: Promise<string>, bookingId: string, query = '') {
  return GET(
    new Request(`http://localhost/api/bookings/${bookingId}/messages${query}`, {
      headers: await headers(auth),
    }),
    context(bookingId),
  );
}

async function read(auth: Promise<string>, bookingId: string) {
  return markRead(
    new Request(`http://localhost/api/bookings/${bookingId}/messages/read`, {
      method: 'POST',
      headers: await headers(auth),
    }),
    context(bookingId),
  );
}

async function setBlock(auth: Promise<string>, bookingId: string, blocked: boolean) {
  const request = new Request(`http://localhost/api/bookings/${bookingId}/chat/block`, {
    method: blocked ? 'POST' : 'DELETE',
    headers: await headers(auth),
  });
  return blocked ? block(request, context(bookingId)) : unblock(request, context(bookingId));
}

const texts = async (response: Response) =>
  ((await response.json()).items as { text: string }[]).map((item) => item.text);

// A message written before the conversation existed for this pair, as the migration found it.
function oldMessage(bookingId: string, text: string, conversationId: string | null) {
  db.tick += 1;
  db.messages.push({
    id: `msg-${String(db.tick).padStart(3, '0')}`,
    bookingId,
    senderId: 'client-1',
    text,
    createdAt: new Date(Date.UTC(2026, 11, 1, 9, db.tick)),
    readAt: null,
    conversationId,
  });
}

describe('one conversation per client and provider', () => {
  it('makes the conversation on the first message and puts the message in it', async () => {
    expect((await send(client1(), 'booking-2', 'Bonjour')).status).toBe(201);
    expect(db.conversations).toEqual([
      { id: 'conversation-1', clientId: 'client-1', providerId: 'profile-1', blockedAt: null },
    ]);
    expect(db.messages[0]).toMatchObject({
      bookingId: 'booking-2',
      conversationId: 'conversation-1',
    });
  });

  it('continues the same conversation in a new booking of the same two people', async () => {
    db.conversations.push({
      id: 'conversation-old',
      clientId: 'client-1',
      providerId: 'profile-1',
      blockedAt: null,
    });
    oldMessage('booking-1', 'Merci pour la réparation', 'conversation-old');

    expect((await send(provider1(), 'booking-2', 'Je reviens jeudi')).status).toBe(201);
    expect(db.conversations).toHaveLength(1);
    expect(db.messages[1]).toMatchObject({
      bookingId: 'booking-2',
      conversationId: 'conversation-old',
    });

    // The chat of either booking shows the whole history, oldest first.
    for (const bookingId of ['booking-1', 'booking-2']) {
      expect(await texts(await list(client1(), bookingId))).toEqual([
        'Merci pour la réparation',
        'Je reviens jeudi',
      ]);
    }
  });

  it('keeps the conversations of other pairs apart', async () => {
    await send(client1(), 'booking-2', 'Pour Sami');
    await send(client1(), 'booking-3', 'Pour Nour');
    await send(token('client-2', 'CLIENT'), 'booking-4', 'Amine pour Sami');

    expect(db.conversations).toHaveLength(3);
    expect(await texts(await list(client1(), 'booking-2'))).toEqual(['Pour Sami']);
    expect(await texts(await list(client1(), 'booking-3'))).toEqual(['Pour Nour']);
    expect(await texts(await list(provider1(), 'booking-4'))).toEqual(['Amine pour Sami']);
  });

  it('lets only the two people read it', async () => {
    await send(client1(), 'booking-2', 'Privé');
    expect((await list(token('client-2', 'CLIENT'), 'booking-2')).status).toBe(404);
    expect((await list(token('provider-user-2', 'PROVIDER'), 'booking-2')).status).toBe(404);
    expect((await list(token('admin-1', 'ADMIN'), 'booking-2')).status).toBe(403);
    expect((await send(token('client-2', 'CLIENT'), 'booking-2', 'Intrus')).status).toBe(404);
  });

  it('still follows the status of the booking of the route to say if one can write', async () => {
    await send(client1(), 'booking-2', 'Bonjour');
    expect((await (await list(client1(), 'booking-1')).json()).canSend).toBe(false);
    expect((await (await list(client1(), 'booking-2')).json()).canSend).toBe(true);
    expect((await send(client1(), 'booking-1', 'Sur la réservation terminée')).status).toBe(409);
  });

  it('reads ?after= inside the conversation, across bookings', async () => {
    await send(client1(), 'booking-2', 'Un');
    const first = db.messages[0].id;
    db.bookings[0].status = 'ACCEPTED';
    await send(provider1(), 'booking-1', 'Deux');
    expect(await texts(await list(client1(), 'booking-2', `?after=${first}`))).toEqual(['Deux']);
    // A message of another conversation is not a valid cursor.
    await send(client1(), 'booking-3', 'Ailleurs');
    const elsewhere = db.messages[2].id;
    expect((await list(client1(), 'booking-2', `?after=${elsewhere}`)).status).toBe(400);
  });

  it('marks the whole conversation read, and its notifications of every booking', async () => {
    db.conversations.push({
      id: 'conversation-old',
      clientId: 'client-1',
      providerId: 'profile-1',
      blockedAt: null,
    });
    oldMessage('booking-1', 'Ancien', 'conversation-old');
    db.notifications.push({
      id: 'n-old',
      userId: 'provider-user-1',
      type: 'MESSAGE_RECEIVED',
      data: { bookingId: 'booking-1' },
      readAt: null,
    });
    await send(client1(), 'booking-2', 'Nouveau');
    await send(token('client-2', 'CLIENT'), 'booking-4', 'Autre client');

    const response = await read(provider1(), 'booking-2');
    expect(await response.json()).toEqual({ updated: 2 });
    expect(db.messages.filter((row) => row.readAt !== null).map((row) => row.text)).toEqual([
      'Ancien',
      'Nouveau',
    ]);
    const unread = db.notifications.filter((row) => row.readAt === null);
    expect(unread.map((row) => row.data)).toEqual([{ bookingId: 'booking-4' }]);
  });

  it('never hides a message saved without a conversation (older code or demo data)', async () => {
    oldMessage('booking-1', 'Sans conversation', null);
    expect((await send(provider1(), 'booking-2', 'Avec conversation')).status).toBe(201);
    expect(db.messages[1].conversationId).toBe('conversation-1');
    expect(await texts(await list(client1(), 'booking-2'))).toEqual([
      'Sans conversation',
      'Avec conversation',
    ]);
  });

  it('reads the chat through the bookings of the pair', () => {
    expect(chatScope({ clientId: 'client-1', providerId: 'profile-1' })).toEqual({
      booking: { clientId: 'client-1', providerId: 'profile-1' },
    });
  });
});

describe('ensureConversation', () => {
  it('reads the conversation that another request made at the same moment', async () => {
    const pair = { clientId: 'client-1', providerId: 'profile-1' };
    const lookups = [null, { id: 'conversation-race', blockedAt: null }];
    const fake = {
      directConversation: {
        findUnique: vi.fn(async () => lookups.shift() ?? null),
        create: vi.fn(async () => {
          throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
        }),
      },
    };
    const found = await ensureConversation(fake as never, pair);
    expect(found).toEqual({ id: 'conversation-race', blockedAt: null });
    expect(fake.directConversation.create).toHaveBeenCalledTimes(1);
  });

  it('lets any other database error through', async () => {
    const fake = {
      directConversation: {
        findUnique: vi.fn(async () => null),
        create: vi.fn(async () => {
          throw new Error('Connection lost');
        }),
      },
    };
    await expect(
      ensureConversation(fake as never, { clientId: 'client-1', providerId: 'profile-1' }),
    ).rejects.toThrow('Connection lost');
  });
});

describe('blocking a client from the chat', () => {
  it('stops the client from writing, in every booking of the pair, but not the provider', async () => {
    await send(client1(), 'booking-2', 'Bonjour');
    const response = await setBlock(provider1(), 'booking-2', true);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ blocked: true });

    const refused = await send(client1(), 'booking-2', 'Encore moi');
    expect(refused.status).toBe(403);
    expect((await refused.json()).error.code).toBe('CHAT_BLOCKED');
    db.bookings[0].status = 'ACCEPTED';
    expect((await send(client1(), 'booking-1', 'Par l’autre réservation')).status).toBe(403);
    expect((await send(provider1(), 'booking-2', 'Dernier message')).status).toBe(201);

    // The client can still read; the answer says it is blocked and that they can not write.
    const clientView = await (await list(client1(), 'booking-2')).json();
    expect(clientView).toMatchObject({ blocked: true, canSend: false });
    expect(clientView.items.map((item: { text: string }) => item.text)).toEqual([
      'Bonjour',
      'Dernier message',
    ]);
    expect(await (await list(provider1(), 'booking-2')).json()).toMatchObject({
      blocked: true,
      canSend: true,
    });
  });

  it('does not touch the other conversations of the client', async () => {
    await setBlock(provider1(), 'booking-2', true);
    expect((await send(client1(), 'booking-3', 'Pour Nour')).status).toBe(201);
  });

  it('works before any message, and blocking twice keeps the first date', async () => {
    await setBlock(provider1(), 'booking-2', true);
    const first = db.conversations[0].blockedAt;
    expect(first).toBeInstanceOf(Date);
    await setBlock(provider1(), 'booking-2', true);
    expect(db.conversations[0].blockedAt).toBe(first);
  });

  it('can be undone', async () => {
    await setBlock(provider1(), 'booking-2', true);
    const response = await setBlock(provider1(), 'booking-2', false);
    expect(await response.json()).toEqual({ blocked: false });
    expect(db.conversations[0].blockedAt).toBeNull();
    expect((await send(client1(), 'booking-2', 'Merci')).status).toBe(201);
    expect((await (await list(client1(), 'booking-2')).json()).blocked).toBe(false);
  });

  it('is for the provider of the booking only', async () => {
    expect((await setBlock(client1(), 'booking-2', true)).status).toBe(403);
    expect((await setBlock(token('admin-1', 'ADMIN'), 'booking-2', true)).status).toBe(403);
    expect((await setBlock(token('provider-user-2', 'PROVIDER'), 'booking-2', true)).status).toBe(
      404,
    );
    expect((await setBlock(provider1(), 'booking-3', true)).status).toBe(404);
    expect((await setBlock(provider1(), 'nope', true)).status).toBe(404);
    expect(db.conversations).toEqual([]);
  });

  it('needs a logged-in provider', async () => {
    const response = await block(
      new Request('http://localhost/api/bookings/booking-2/chat/block', { method: 'POST' }),
      context('booking-2'),
    );
    expect(response.status).toBe(401);
  });

  it('only stops the client of the conversation', () => {
    const blocked = { blockedAt: new Date() };
    expect(isBlockedSender(blocked, 'client-1', 'client-1')).toBe(true);
    expect(isBlockedSender(blocked, 'client-1', 'provider-user-1')).toBe(false);
    expect(isBlockedSender({ blockedAt: null }, 'client-1', 'client-1')).toBe(false);
    expect(isBlockedSender(null, 'client-1', 'client-1')).toBe(false);
  });
});
