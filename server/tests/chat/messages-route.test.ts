import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET, POST } from '@/app/api/bookings/[id]/messages/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with in-memory tables of users, bookings and
// messages. The fake applies the `where`, the order and `take` it receives, so the tests check what
// the route asks the database for and what comes back.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type UserRow = { id: string; name: string; phone: string; role: Role };
type BookingRow = { id: string; status: string; clientId: string; providerUserId: string };
type MessageRow = {
  id: string;
  bookingId: string;
  senderId: string;
  text: string;
  createdAt: Date;
  readAt: Date | null;
};
type BookingWhere = { id: string; clientId?: string; provider?: { userId: string } };
type MessageWhere = {
  id?: string;
  bookingId: string;
  senderId?: string;
  readAt?: { not: null };
  OR?: [{ createdAt: { gt: Date } }, { createdAt: Date; id: { gt: string } }];
};

const { findUnique, db } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  db: {
    users: [] as UserRow[],
    bookings: [] as BookingRow[],
    messages: [] as MessageRow[],
    notifications: [] as { userId: string; type: string; body: string; data: unknown }[],
    // What the locking read answers when it differs from the first read (a change in between).
    lockedStatus: null as string | null,
  },
}));
vi.mock('@/lib/prisma', () => {
  const booking = {
    findFirst: async ({ where }: { where: BookingWhere }) => {
      const found = db.bookings.find(
        (row) =>
          row.id === where.id &&
          (where.clientId === undefined || row.clientId === where.clientId) &&
          (where.provider === undefined || row.providerUserId === where.provider.userId),
      );
      if (!found) return null;
      const name = (id: string) => db.users.find((user) => user.id === id)?.name ?? '';
      return {
        ...found,
        client: { name: name(found.clientId) },
        provider: { userId: found.providerUserId, user: { name: name(found.providerUserId) } },
      };
    },
  };
  const notification = {
    create: async ({ data }: { data: (typeof db.notifications)[number] }) => {
      db.notifications.push(data);
      return data;
    },
  };
  const matches = (row: MessageRow, where: MessageWhere) => {
    if (row.bookingId !== where.bookingId) return false;
    if (where.senderId !== undefined && row.senderId !== where.senderId) return false;
    if (where.readAt && row.readAt === null) return false;
    if (where.id !== undefined && row.id !== where.id) return false;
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
        .sort(
          (a, b) =>
            sign * (a.createdAt.getTime() - b.createdAt.getTime() || (a.id < b.id ? -1 : 1)),
        )
        .slice(0, take);
    },
    findFirst: async ({
      where,
      orderBy,
    }: {
      where: MessageWhere;
      orderBy?: { createdAt?: 'asc' | 'desc' }[];
    }) => {
      const found = db.messages.filter((row) => matches(row, where));
      if (orderBy) found.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return found[0] ?? null;
    },
    create: async ({ data }: { data: Pick<MessageRow, 'bookingId' | 'senderId' | 'text'> }) => {
      const row = { id: `new-${db.messages.length}`, createdAt: new Date(), readAt: null, ...data };
      db.messages.push(row);
      return row;
    },
  };
  const tx = {
    user: { findUnique },
    booking,
    bookingMessage,
    notification,
    $queryRaw: async (_parts: TemplateStringsArray, id: string) => {
      const row = db.bookings.find((item) => item.id === id);
      return row ? [{ status: db.lockedStatus ?? row.status }] : [];
    },
  };
  return {
    prisma: {
      user: { findUnique },
      booking,
      bookingMessage,
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const SECRET = 'test-secret-for-chat-tests-0123456789abcdef012345';

function message(n: number, over: Partial<MessageRow> = {}): MessageRow {
  return {
    id: `msg-${String(n).padStart(3, '0')}`,
    bookingId: 'booking-1',
    senderId: n % 2 ? 'client-1' : 'provider-user-1',
    text: `Message ${n}`,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, n)),
    readAt: null,
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
    { id: 'provider-user-2', name: 'Nour Ben Ali', phone: '+21620000004', role: 'PROVIDER' },
    { id: 'admin-1', name: 'Admin', phone: '+21620000005', role: 'ADMIN' },
  ];
  db.bookings = [
    {
      id: 'booking-1',
      status: 'ACCEPTED',
      clientId: 'client-1',
      providerUserId: 'provider-user-1',
    },
    {
      id: 'booking-2',
      status: 'ACCEPTED',
      clientId: 'client-2',
      providerUserId: 'provider-user-2',
    },
  ];
  db.messages = [message(1), message(2), message(3), message(9, { bookingId: 'booking-2' })];
  db.lockedStatus = null;
  db.notifications = [];
  findUnique.mockReset().mockImplementation(async ({ where }) => {
    const user = db.users.find((u) => u.id === where.id);
    return user ? { ...user, email: `${user.id}@test.tn` } : null;
  });
});

afterEach(() => vi.unstubAllEnvs());

async function headers(userId: string | null): Promise<Record<string, string>> {
  if (!userId) return {};
  const role = db.users.find((u) => u.id === userId)?.role ?? 'CLIENT';
  return { Authorization: `Bearer ${await signToken({ userId, role })}` };
}

async function get(userId: string | null, booking = 'booking-1', query = '') {
  return GET(
    new Request(`http://localhost/api/bookings/${booking}/messages${query}`, {
      headers: await headers(userId),
    }),
    { params: Promise.resolve({ id: booking }) },
  );
}

async function post(userId: string | null, body: unknown, booking = 'booking-1') {
  return POST(
    new Request(`http://localhost/api/bookings/${booking}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(await headers(userId)) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: booking }) },
  );
}

const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id);

describe('who may use the chat', () => {
  it.each(['client-1', 'provider-user-1'])('lets %s read and write', async (userId) => {
    expect((await get(userId)).status).toBe(200);
    expect((await post(userId, { text: 'Bonjour' })).status).toBe(201);
  });

  it.each(['client-2', 'provider-user-2'])(
    'answers 404 to %s, and writes nothing',
    async (userId) => {
      const read = await get(userId);
      expect(read.status).toBe(404);
      expect((await read.json()).error.code).toBe('NOT_FOUND');
      expect((await post(userId, { text: 'Bonjour' })).status).toBe(404);
      expect(db.messages).toHaveLength(4);
    },
  );

  it('answers 404 for a booking that does not exist', async () => {
    expect((await get('client-1', 'nope')).status).toBe(404);
    expect((await get('client-1', 'x'.repeat(200))).status).toBe(404);
  });

  it('answers 401 without a login and 403 to an admin', async () => {
    expect((await get(null)).status).toBe(401);
    expect((await post(null, { text: 'x' })).status).toBe(401);
    expect((await get('admin-1')).status).toBe(403);
    expect((await post('admin-1', { text: 'x' })).status).toBe(403);
  });
});

describe('GET messages', () => {
  it('answers the messages of this booking, oldest first', async () => {
    const response = await get('client-1');
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(ids(body)).toEqual(['msg-001', 'msg-002', 'msg-003']);
    expect(body.canSend).toBe(true);
    expect(body.items[0]).toEqual({
      id: 'msg-001',
      senderId: 'client-1',
      text: 'Message 1',
      createdAt: '2026-12-01T00:01:00.000Z',
      readAt: null,
      replyTo: null,
    });
  });

  it('answers only the newer ones with ?after=', async () => {
    const body = await (await get('client-1', 'booking-1', '?after=msg-001')).json();
    expect(ids(body)).toEqual(['msg-002', 'msg-003']);
    const none = await (await get('client-1', 'booking-1', '?after=msg-003')).json();
    expect(none.items).toEqual([]);
  });

  it('does not skip a message of the same moment', async () => {
    db.messages = [message(1), message(2, { createdAt: message(1).createdAt })];
    const body = await (await get('client-1', 'booking-1', '?after=msg-001')).json();
    expect(ids(body)).toEqual(['msg-002']);
  });

  it('keeps the latest 200 of a long chat', async () => {
    db.messages = Array.from({ length: 205 }, (_, index) => message(index + 1));
    const body = await (await get('client-1')).json();
    expect(body.items).toHaveLength(200);
    expect(body.items[0].id).toBe('msg-006');
    expect(body.items[199].id).toBe('msg-205');
  });

  it.each(['?after=', '?after=nope', '?after=msg-009'])('answers 400 for %s', async (query) => {
    const response = await get('client-1', 'booking-1', query);
    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.after).toBeDefined();
  });

  it.each(['PENDING', 'DECLINED', 'COMPLETED', 'CANCELLED'])(
    'can still be read when the booking is %s, but says it is read-only',
    async (status) => {
      db.bookings[0].status = status;
      const body = await (await get('client-1')).json();
      expect(body.items).toHaveLength(3);
      expect(body.canSend).toBe(false);
    },
  );
});

describe('POST a message', () => {
  it('creates it with the logged-in user as sender and the text trimmed', async () => {
    const response = await post('provider-user-1', {
      text: '  J’arrive à 9 h.  ',
      senderId: 'client-1',
    });
    expect(response.status).toBe(201);
    expect((await response.json()).message).toMatchObject({
      senderId: 'provider-user-1',
      text: 'J’arrive à 9 h.',
      readAt: null,
    });
  });

  it.each([
    ['client-1', 'provider-user-1', 'Nouveau message de Leila K.'],
    ['provider-user-1', 'client-1', 'Nouveau message de Sami Trabelsi'],
  ])('tells the other party when %s writes', async (sender, recipient, body) => {
    await post(sender, { text: 'Bonjour' });
    expect(db.notifications).toEqual([
      {
        userId: recipient,
        type: 'MESSAGE_RECEIVED',
        title: 'Nouveau message',
        body,
        data: { bookingId: 'booking-1' },
      },
    ]);
  });

  it('keeps the text of the message out of the notification', async () => {
    await post('client-1', { text: 'Le code de la porte est 4512' });
    expect(JSON.stringify(db.notifications)).not.toContain('4512');
  });

  it('notifies nobody when the message is refused', async () => {
    db.bookings[0].status = 'CANCELLED';
    await post('client-1', { text: 'Bonjour' });
    await post('client-2', { text: 'Bonjour' });
    expect(db.notifications).toEqual([]);
  });

  it.each(['ACCEPTED', 'IN_PROGRESS'])('is open when the booking is %s', async (status) => {
    db.bookings[0].status = status;
    expect((await post('client-1', { text: 'Bonjour' })).status).toBe(201);
  });

  it.each(['PENDING', 'DECLINED', 'COMPLETED', 'CANCELLED'])(
    'answers 409 CHAT_CLOSED when the booking is %s',
    async (status) => {
      db.bookings[0].status = status;
      const response = await post('client-1', { text: 'Bonjour' });
      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('CHAT_CLOSED');
      expect(db.messages).toHaveLength(4);
    },
  );

  it('uses the status of the locked row, not the one read before', async () => {
    db.lockedStatus = 'CANCELLED';
    expect((await post('client-1', { text: 'Bonjour' })).status).toBe(409);
  });

  it.each([{}, { text: '' }, { text: '   ' }, { text: 5 }, { text: 'a'.repeat(2001) }])(
    'answers 400 for %o',
    async (body) => {
      const response = await post('client-1', body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.fields.text).toBeDefined();
    },
  );

  it('accepts 2000 characters', async () => {
    expect((await post('client-1', { text: 'a'.repeat(2000) })).status).toBe(201);
  });

  it('answers 400 for a body that is not JSON', async () => {
    expect((await post('client-1', 'not json')).status).toBe(400);
  });
});

describe('lastSeen', () => {
  const lastSeen = async (userId: string) => (await (await get(userId)).json()).lastSeen;

  it('is null while nothing of the caller was read', async () => {
    expect(await lastSeen('client-1')).toBeNull();
  });

  it('is the latest read message of the caller, not one of the other party', async () => {
    const readAt = new Date('2026-12-20T13:32:00.000Z');
    db.messages = [
      message(1, { readAt }),
      message(2, { readAt }),
      message(3, { readAt }),
      message(5),
    ];

    expect(await lastSeen('client-1')).toEqual({ id: 'msg-003', readAt: readAt.toISOString() });
    expect(await lastSeen('provider-user-1')).toEqual({
      id: 'msg-002',
      readAt: readAt.toISOString(),
    });
  });
});
