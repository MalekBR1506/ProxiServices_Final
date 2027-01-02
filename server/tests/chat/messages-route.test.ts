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
  audioUrl?: string | null;
  audioMs?: number | null;
  createdAt: Date;
  readAt: Date | null;
};
type BookingWhere = { id: string; clientId?: string; provider?: { userId: string } };
type MessageWhere = {
  id?: string;
  bookingId: string;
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
    findFirst: async ({ where }: { where: MessageWhere }) =>
      db.messages.find((row) => matches(row, where)) ?? null,
    create: async ({
      data,
    }: {
      data: Pick<MessageRow, 'bookingId' | 'senderId' | 'text' | 'audioUrl' | 'audioMs'>;
    }) => {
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

// The sounds are stored with lib/storage.ts: replaced by a fake that remembers what was saved or deleted.
const { files } = vi.hoisted(() => ({
  files: {
    saved: [] as { folder: string; bytes: Uint8Array; contentType: string; origin?: string }[],
    deleted: [] as string[],
  },
}));
vi.mock('@/lib/storage', () => ({
  saveFile: async (input: { folder: string; bytes: Uint8Array; contentType: string }) => {
    files.saved.push(input);
    return { url: `http://phone/api/uploads/${input.folder}/sound-${files.saved.length}.m4a` };
  },
  deleteFile: async (url: string) => {
    files.deleted.push(url);
  },
}));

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
  files.saved = [];
  files.deleted = [];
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

// ---------- voice messages ----------

// A few bytes that look like an M4A file: 4 bytes of size, "ftyp", the brand.
const M4A = Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftypM4A '), 0, 0, 0, 0, 1, 2, 3, 4]);

type VoiceParts = { audio?: Uint8Array | null; durationMs?: string | null; type?: string };

async function postVoice(
  userId: string | null,
  { audio = M4A, durationMs = '5000', type = 'audio/mp4' }: VoiceParts = {},
  booking = 'booking-1',
  extraHeaders: Record<string, string> = {},
) {
  const form = new FormData();
  if (audio) form.append('audio', new Blob([audio as BlobPart], { type }), 'voice.m4a');
  if (durationMs !== null) form.append('durationMs', durationMs);
  return POST(
    new Request(`http://0.0.0.0:3000/api/bookings/${booking}/messages`, {
      method: 'POST',
      headers: { host: '192.168.1.20:3000', ...(await headers(userId)), ...extraHeaders },
      body: form,
    }),
    { params: Promise.resolve({ id: booking }) },
  );
}

describe('POST a voice message', () => {
  it('creates a message with the sound, its length and an empty text', async () => {
    const response = await postVoice('client-1');
    expect(response.status).toBe(201);
    const { message } = await response.json();
    expect(message).toMatchObject({
      senderId: 'client-1',
      text: '',
      audioUrl: 'http://phone/api/uploads/voice/sound-1.m4a',
      audioMs: 5000,
      readAt: null,
    });
    expect(db.messages.at(-1)).toMatchObject({ audioMs: 5000, text: '' });
  });

  it('stores the sound in the folder "voice", with the address the phone used', async () => {
    await postVoice('provider-user-1');
    expect(files.saved).toHaveLength(1);
    expect(files.saved[0]).toMatchObject({
      folder: 'voice',
      contentType: 'audio/mp4',
      origin: 'http://192.168.1.20:3000',
    });
    expect(Array.from(files.saved[0].bytes)).toEqual(Array.from(M4A));
  });

  it('notifies the other party without the sound', async () => {
    await postVoice('client-1');
    expect(db.notifications).toEqual([
      {
        userId: 'provider-user-1',
        type: 'MESSAGE_RECEIVED',
        title: 'Nouveau message',
        body: 'Nouveau message de Leila K.',
        data: { bookingId: 'booking-1' },
      },
    ]);
  });

  it('shows the voice message in the list, and text messages without a sound', async () => {
    await postVoice('client-1');
    const body = await (await get('provider-user-1')).json();
    const voice = body.items.at(-1);
    expect(voice.audioUrl).toBe('http://phone/api/uploads/voice/sound-1.m4a');
    expect(voice.audioMs).toBe(5000);
    expect(body.items[0].audioUrl ?? null).toBeNull();
  });

  it.each([1000, 60000])('accepts a length of %i ms', async (ms) => {
    expect((await postVoice('client-1', { durationMs: String(ms) })).status).toBe(201);
  });

  it.each([undefined, '', '999', '500', '60001', '12.5', '1e3', '-1000', 'abc'])(
    'answers 400 for the length %s, and stores nothing',
    async (durationMs) => {
      const response = await postVoice('client-1', {
        durationMs: durationMs === undefined ? null : durationMs,
      });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.fields.durationMs).toBeDefined();
      expect(files.saved).toEqual([]);
      expect(db.messages).toHaveLength(4);
    },
  );

  it('answers 400 when the sound is missing or empty', async () => {
    for (const audio of [null, new Uint8Array(0)]) {
      const response = await postVoice('client-1', { audio });
      expect(response.status).toBe(400);
      expect((await response.json()).error.fields.audio).toBeDefined();
    }
    expect(files.saved).toEqual([]);
  });

  it('answers 413 FILE_TOO_LARGE above 2 MB', async () => {
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(M4A);
    const response = await postVoice('client-1', { audio: big });
    expect(response.status).toBe(413);
    expect((await response.json()).error.code).toBe('FILE_TOO_LARGE');
    expect(files.saved).toEqual([]);
    expect(db.messages).toHaveLength(4);
  });

  it('accepts exactly 2 MB', async () => {
    const edge = new Uint8Array(2 * 1024 * 1024);
    edge.set(M4A);
    expect((await postVoice('client-1', { audio: edge })).status).toBe(201);
  });

  it('refuses a huge body from its Content-Length, before reading it', async () => {
    const response = await postVoice('client-1', {}, 'booking-1', {
      'content-length': String(50 * 1024 * 1024),
    });
    expect(response.status).toBe(413);
    expect(files.saved).toEqual([]);
  });

  it.each([
    ['an mp3', Uint8Array.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0])],
    ['a wav', Uint8Array.from(Buffer.from('RIFF\0\0\0\0WAVEfmt '))],
    ['text', Uint8Array.from(Buffer.from('not a sound at all'))],
    ['a photo', Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1])],
    ['a heic image', Uint8Array.from([0, 0, 0, 24, ...Buffer.from('ftypheic'), 0, 0, 0, 0])],
  ])('answers 415 for %s, even when it says audio/mp4', async (_name, audio) => {
    const response = await postVoice('client-1', { audio, type: 'audio/mp4' });
    expect(response.status).toBe(415);
    expect((await response.json()).error.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect(files.saved).toEqual([]);
  });

  it('accepts an M4A file whatever its declared type', async () => {
    expect((await postVoice('client-1', { type: 'application/octet-stream' })).status).toBe(201);
  });

  it('answers 401 without a login, 403 to an admin and 404 to an outsider', async () => {
    expect((await postVoice(null)).status).toBe(401);
    expect((await postVoice('admin-1')).status).toBe(403);
    expect((await postVoice('client-2')).status).toBe(404);
    expect((await postVoice('provider-user-2')).status).toBe(404);
    expect((await postVoice('client-1', {}, 'nope')).status).toBe(404);
    expect(db.messages).toHaveLength(4);
  });

  it("deletes the stored sound when the booking is not the caller's", async () => {
    await postVoice('client-2');
    expect(files.saved).toHaveLength(1);
    expect(files.deleted).toEqual(['http://phone/api/uploads/voice/sound-1.m4a']);
    expect(db.notifications).toEqual([]);
  });

  it.each(['PENDING', 'DECLINED', 'COMPLETED', 'CANCELLED'])(
    'answers 409 CHAT_CLOSED when the booking is %s, and deletes the sound',
    async (status) => {
      db.bookings[0].status = status;
      const response = await postVoice('client-1');
      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('CHAT_CLOSED');
      expect(files.deleted).toEqual(
        files.saved.map((_, i) => `http://phone/api/uploads/voice/sound-${i + 1}.m4a`),
      );
      expect(db.messages).toHaveLength(4);
      expect(db.notifications).toEqual([]);
    },
  );

  it('is open while the booking is IN_PROGRESS', async () => {
    db.bookings[0].status = 'IN_PROGRESS';
    expect((await postVoice('client-1')).status).toBe(201);
  });

  it('keeps the text path working', async () => {
    const response = await post('client-1', { text: 'Bonjour' });
    expect(response.status).toBe(201);
    expect((await response.json()).message).toMatchObject({ text: 'Bonjour' });
    expect(files.saved).toEqual([]);
  });
});
