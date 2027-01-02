import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { POST as markRead } from '@/app/api/bookings/[id]/messages/read/route';
import { GET as getUnread } from '@/app/api/messages/unread/route';
import { signToken } from '@/lib/auth/session';

// Who may use the chat of a booking, on every chat route. No database: Prisma is replaced by a small
// fake that applies the ownership filter it receives, so a route that forgot the filter fails here.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type BookingRow = { id: string; status: string; clientId: string; providerUserId: string };
type MessageRow = {
  id: string;
  bookingId: string;
  senderId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
};
type Ownership = { clientId?: string; provider?: { userId: string } };

const { findUnique, db } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  db: {
    bookings: [] as BookingRow[],
    messages: [] as MessageRow[],
    notifications: 0,
  },
}));

vi.mock('@/lib/prisma', () => {
  // An empty filter would match everybody's bookings: it matches nothing here.
  const owns = (row: BookingRow, where: Ownership) =>
    (where.clientId !== undefined || where.provider !== undefined) &&
    (where.clientId === undefined || row.clientId === where.clientId) &&
    (where.provider === undefined || row.providerUserId === where.provider.userId);
  const unreadFor = (userId: string) =>
    db.messages.filter((row) => row.readAt === null && row.senderId !== userId);

  const booking = {
    findFirst: async ({ where }: { where: Ownership & { id: string } }) => {
      const found = db.bookings.find((row) => row.id === where.id && owns(row, where));
      if (!found) return null;
      return {
        ...found,
        client: { name: 'Leila Karoui' },
        provider: { userId: found.providerUserId, user: { name: 'Sami Trabelsi' } },
      };
    },
    findMany: async ({ where }: { where: { clientId: string } }) =>
      db.bookings.filter((row) => row.clientId === where.clientId).map((row) => ({ id: row.id })),
  };
  // The chat of a booking reads the messages of every booking of its client and provider (R36):
  // `where.booking` is that pair. The rows here have no provider profile id (both sides are undefined),
  // and each client has one booking, so it picks the messages of the booking as before.
  type Pair = { clientId: string; providerId?: string };
  const inPair = (message: MessageRow, pair: Pair) => {
    const row = db.bookings.find((item) => item.id === message.bookingId) as
      (BookingRow & { providerId?: string }) | undefined;
    return (
      row !== undefined && row.clientId === pair.clientId && row.providerId === pair.providerId
    );
  };
  const bookingMessage = {
    findMany: async ({ where }: { where: { booking: Pair } }) =>
      db.messages.filter((row) => inPair(row, where.booking)),
    create: async ({ data }: { data: Pick<MessageRow, 'bookingId' | 'senderId' | 'text'> }) => {
      const row = { id: `new-${db.messages.length}`, createdAt: new Date(), readAt: null, ...data };
      db.messages.push(row);
      return row;
    },
    updateMany: async ({
      where,
      data,
    }: {
      where: { booking: Pair; senderId: { not: string } };
      data: { readAt: Date };
    }) => {
      const rows = unreadFor(where.senderId.not).filter((row) => inPair(row, where.booking));
      rows.forEach((row) => (row.readAt = data.readAt));
      return { count: rows.length };
    },
    groupBy: async ({ where }: { where: { senderId: { not: string }; booking: Ownership } }) =>
      db.bookings
        .filter((row) => owns(row, where.booking))
        .map((row) => ({
          bookingId: row.id,
          _count: {
            _all: unreadFor(where.senderId.not).filter((item) => item.bookingId === row.id).length,
          },
        }))
        .filter((row) => row._count._all > 0),
  };
  const notification = {
    create: async () => {
      db.notifications += 1;
    },
    findMany: async () => [],
  };
  // The conversation of the two people (R36): these tests run as if none existed yet, so the chat shows
  // the messages of the booking. tests/chat/conversation-pair.test.ts covers a shared conversation.
  const directConversation = {
    findUnique: async () => null,
    create: async () => ({ id: 'conversation-1', blockedAt: null }),
  };
  const tx = {
    booking,
    bookingMessage,
    notification,
    directConversation,
    $queryRaw: async (_parts: TemplateStringsArray, id: string) =>
      db.bookings.filter((row) => row.id === id),
  };
  return {
    prisma: {
      user: { findUnique },
      booking,
      bookingMessage,
      directConversation,
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const SECRET = 'test-secret-for-chat-permissions-0123456789abcdef';

const ROLES: Record<string, Role> = {
  client: 'CLIENT',
  provider: 'PROVIDER',
  'other-client': 'CLIENT',
  'other-provider': 'PROVIDER',
  admin: 'ADMIN',
};
const PARTICIPANTS = ['client', 'provider'];
const OUTSIDERS = ['other-client', 'other-provider'];

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.bookings = [
    { id: 'booking-1', status: 'ACCEPTED', clientId: 'client', providerUserId: 'provider' },
  ];
  // One unread message from each side.
  db.messages = ['client', 'provider'].map((senderId, index) => ({
    id: `msg-${index}`,
    bookingId: 'booking-1',
    senderId,
    text: `Message of the ${senderId}`,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)),
    readAt: null,
  }));
  db.notifications = 0;
  findUnique.mockReset().mockImplementation(async ({ where }: { where: { id: string } }) => ({
    id: where.id,
    name: where.id,
    phone: '+21620000000',
    email: `${where.id}@test.tn`,
    role: ROLES[where.id],
  }));
});

afterEach(() => vi.unstubAllEnvs());

async function request(userId: string | null, method: string, body?: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userId) {
    headers.Authorization = `Bearer ${await signToken({ userId, role: ROLES[userId] })}`;
  }
  return new Request('http://localhost/api/bookings/booking-1/messages', {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const context = { params: Promise.resolve({ id: 'booking-1' }) };

const read = async (userId: string | null) => GET(await request(userId, 'GET'), context);
const send = async (userId: string | null) =>
  POST(await request(userId, 'POST', { text: 'Bonjour' }), context);
const open = async (userId: string | null) => markRead(await request(userId, 'POST'), context);
const unread = async (userId: string | null) => getUnread(await request(userId, 'GET'));

const unreadIds = () => db.messages.filter((row) => row.readAt === null).map((row) => row.id);

describe('the participants of the booking', () => {
  it.each(PARTICIPANTS)('lets the %s read (200) and send (201)', async (userId) => {
    const list = await read(userId);
    expect(list.status).toBe(200);
    expect((await list.json()).items).toHaveLength(2);
    expect((await send(userId)).status).toBe(201);
    expect(db.messages).toHaveLength(3);
  });

  it.each([
    ['client', 'msg-0'],
    ['provider', 'msg-1'],
  ])('lets the %s mark the chat as read, not their own message', async (userId, own) => {
    const response = await open(userId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ updated: 1 });
    expect(unreadIds()).toEqual([own]);
  });

  it.each(PARTICIPANTS)('counts the message of the other side for the %s', async (userId) => {
    const response = await unread(userId);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ items: [{ bookingId: 'booking-1', count: 1 }] });
  });
});

describe('anybody else', () => {
  it.each(OUTSIDERS)('answers 404 to %s and changes nothing', async (userId) => {
    for (const call of [read, send, open]) {
      const response = await call(userId);
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
    expect(db.messages).toHaveLength(2);
    expect(unreadIds()).toEqual(['msg-0', 'msg-1']);
    expect(db.notifications).toBe(0);
  });

  it.each(OUTSIDERS)('counts nothing of this chat for %s', async (userId) => {
    expect(await (await unread(userId)).json()).toEqual({ items: [] });
  });

  it.each([
    [401, 'a visitor who is not logged in', null],
    [403, 'an admin', 'admin'],
  ])('answers %i to %s on every route', async (status, _who, userId) => {
    for (const call of [read, send, open, unread]) {
      expect((await call(userId)).status).toBe(status);
    }
    expect(db.messages).toHaveLength(2);
    expect(unreadIds()).toHaveLength(2);
  });
});

describe('a cancelled booking', () => {
  beforeEach(() => {
    db.bookings[0].status = 'CANCELLED';
  });

  it.each(PARTICIPANTS)('answers 409 when the %s writes, and keeps the history', async (userId) => {
    const response = await send(userId);
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('CHAT_CLOSED');
    expect(db.messages).toHaveLength(2);
    expect(db.notifications).toBe(0);

    const list = await read(userId);
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({ canSend: false });
    expect((await open(userId)).status).toBe(200);
  });

  it.each(OUTSIDERS)('still answers 404, not 409, to %s', async (userId) => {
    expect((await send(userId)).status).toBe(404);
  });
});
