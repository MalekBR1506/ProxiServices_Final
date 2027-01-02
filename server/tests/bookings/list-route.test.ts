import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with an in-memory table of bookings. The fake
// findMany really applies the `where`, the order, `skip` and `take` it receives, so the tests check
// what the route asks the database for AND what comes back.
type UserRow = Record<string, unknown>;
// A booking as the database returns it, with the user id of its provider (what the where looks at).
type Row = {
  id: string;
  status: string;
  clientId: string;
  scheduledAt: Date;
  createdAt: Date;
  provider: { id: string; userId: string; [key: string]: unknown };
  [key: string]: unknown;
};
type Where = { clientId?: string; provider?: { userId?: string }; status?: string };
const { findUnique, findMany, count, transaction, db } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  transaction: vi.fn(),
  db: { users: [] as UserRow[], bookings: [] as Row[] },
}));
// Expiry has its own tests (expire.test.ts).
vi.mock('@/lib/booking/expire', () => ({ expireRequests: vi.fn() }));

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique }, booking: { findMany, count }, $transaction: transaction },
}));
// The badges of the clients have their own tests (tests/badges/): here a fake that gives
// "Membre depuis 2026" to every client it is asked about.
const clientBadgesFor = vi.hoisted(() =>
  vi.fn(
    async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, [{ id: 'MEMBER_SINCE', year: 2026 }]])),
  ),
);
vi.mock('@/lib/badges/batch', () => ({ clientBadgesFor }));

const SECRET = 'test-secret-for-list-bookings-tests-0123456789abcdef';

// What the where of the route can contain: the owner of the booking, and an optional status.
function matches(row: Row, where: Where): boolean {
  if (where.clientId !== undefined && row.clientId !== where.clientId) return false;
  if (where.provider?.userId !== undefined && row.provider.userId !== where.provider.userId) {
    return false;
  }
  if (where.status !== undefined && row.status !== where.status) return false;
  return true;
}

function booking(id: string, over: Partial<Row> = {}): Row {
  return {
    id,
    status: 'PENDING',
    clientId: 'client-1',
    scheduledAt: new Date('2026-12-08T09:30:00.000Z'),
    address: 'Rue de la République, Ben Arous',
    description: 'Fuite chauffe-eau. Vanne déjà fermée.',
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-01T08:00:00.000Z'),
    acceptedAt: null,
    startedAt: null,
    completedAt: null,
    client: { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001' },
    provider: {
      id: 'profile-1',
      userId: 'provider-user-1',
      phone: '+21620000009',
      ratingAvg: 4.9,
      ratingCount: 32,
      user: { name: 'Sami Trabelsi' },
      categories: [],
    },
    service: {
      id: 'service-1',
      title: 'Réparation chauffe-eau',
      priceMin: null,
      priceMax: null,
      category: { slug: 'plumbing' },
    },
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
    { id: 'provider-user-2', name: 'Nadia Ben Ali', phone: '+21620000004', role: 'PROVIDER' },
    { id: 'admin-1', name: 'Admin', phone: '+21620000005', role: 'ADMIN' },
  ];
  db.bookings = [];

  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((user) => user.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
  findMany.mockReset().mockImplementation(async ({ where, orderBy, skip, take }) => {
    const rows = db.bookings.filter((row) => matches(row, where));
    rows.sort((a, b) => {
      for (const key of orderBy as Record<string, 'asc' | 'desc'>[]) {
        const [field, direction] = Object.entries(key)[0];
        // The keys of the order are dates (scheduledAt, createdAt) and text (id).
        const [x, y] = [a[field], b[field]] as [Date | string, Date | string];
        const compared =
          x instanceof Date && y instanceof Date
            ? x.getTime() - y.getTime()
            : String(x).localeCompare(String(y));
        if (compared !== 0) return direction === 'desc' ? -compared : compared;
      }
      return 0;
    });
    return rows.slice(skip, skip + take);
  });
  count.mockReset().mockImplementation(async ({ where }) => {
    return db.bookings.filter((row) => matches(row, where)).length;
  });
  transaction
    .mockReset()
    .mockImplementation(async (queries: Promise<unknown>[]) => Promise.all(queries));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function get(token: string | undefined, query = ''): Promise<Response> {
  return GET(
    new Request(`http://localhost/api/bookings${query}`, {
      headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
    }),
  );
}

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const asClient = async (query = '', userId = 'client-1') =>
  get(await tokenOf(userId, 'CLIENT'), query);
const asProvider = async (query = '', userId = 'provider-user-1') =>
  get(await tokenOf(userId, 'PROVIDER'), query);
const idsOf = async (response: Response) =>
  ((await response.json()).items as { id: string }[]).map((item) => item.id);

describe('GET /api/bookings: who can call it', () => {
  it('answers 401 without a token, and reads nothing', async () => {
    const response = await get(undefined);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('answers 403 FORBIDDEN to an admin: they are not a client or a provider', async () => {
    const response = await get(await tokenOf('admin-1', 'ADMIN'));

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'FORBIDDEN', message: "You don't have access to this." },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('uses the role of the database, not the one of the token', async () => {
    // A token that says CLIENT for an admin of the database.
    expect((await get(await tokenOf('admin-1', 'CLIENT'))).status).toBe(403);
  });
});

describe('GET /api/bookings: a client', () => {
  it('sees only the bookings they created', async () => {
    db.bookings = [
      booking('mine-1'),
      booking('other-client', { clientId: 'client-2' }),
      booking('mine-2', { scheduledAt: new Date('2026-12-09T09:30:00.000Z') }),
    ];

    const response = await asClient();

    expect(response.status).toBe(200);
    expect(await idsOf(response)).toEqual(['mine-2', 'mine-1']);
  });

  it('filters on their own id, never on something the request says', async () => {
    db.bookings = [booking('mine')];

    await asClient('?clientId=client-2&providerId=profile-1');

    expect(findMany.mock.calls[0][0].where).toEqual({ clientId: 'client-1' });
  });

  it('gets an empty page for a client without any booking', async () => {
    db.bookings = [booking('other', { clientId: 'client-2' })];

    expect(await (await asClient()).json()).toEqual({ items: [], page: 1, limit: 20, total: 0 });
  });

  it('gets the booking object of the contract, with the names, phones and the service', async () => {
    db.bookings = [booking('mine')];

    const { items } = await (await asClient()).json();

    expect(items).toEqual([
      {
        id: 'mine',
        status: 'PENDING',
        scheduledAt: '2026-12-08T09:30:00.000Z',
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-01T08:00:00.000Z',
        acceptedAt: null,
        startedAt: null,
        completedAt: null,
        // No phone before the provider accepts.
        client: { id: 'client-1', name: 'Leila Karoui', phone: null },
        provider: {
          id: 'profile-1',
          name: 'Sami Trabelsi',
          phone: '+21620000009',
          ratingAvg: 4.9,
          ratingCount: 32,
        },
        categorySlug: 'plumbing',
        service: {
          id: 'service-1',
          title: 'Réparation chauffe-eau',
          priceMin: null,
          priceMax: null,
        },
        review: null,
      },
    ]);
  });
});

describe('GET /api/bookings: a provider', () => {
  it('sees the badges of each client, asked once for the clients of the page', async () => {
    clientBadgesFor.mockClear();
    db.bookings = [
      booking('for-me-1'),
      booking('for-me-2', {
        clientId: 'client-2',
        client: { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003' },
        scheduledAt: new Date('2026-12-10T09:30:00.000Z'),
      }),
    ];

    const body = await (await asProvider()).json();

    expect(body.items.map((item: { client: unknown }) => item.client)).toEqual([
      expect.objectContaining({ id: 'client-2', badges: [{ id: 'MEMBER_SINCE', year: 2026 }] }),
      expect.objectContaining({ id: 'client-1', badges: [{ id: 'MEMBER_SINCE', year: 2026 }] }),
    ]);
    expect(clientBadgesFor).toHaveBeenCalledTimes(1);
    expect(clientBadgesFor.mock.calls[0][0]).toEqual(['client-2', 'client-1']);
  });

  it('a client gets no badges in their own list, and none are computed', async () => {
    clientBadgesFor.mockClear();
    db.bookings = [booking('mine')];

    const body = await (await asClient()).json();

    expect(body.items[0].client).not.toHaveProperty('badges');
    expect(clientBadgesFor).not.toHaveBeenCalled();
  });

  it('sees only the bookings sent to their profile, from any client', async () => {
    db.bookings = [
      booking('for-me-1'),
      booking('for-me-2', {
        clientId: 'client-2',
        scheduledAt: new Date('2026-12-10T09:30:00.000Z'),
      }),
      booking('for-someone-else', {
        provider: { ...booking('x').provider, id: 'profile-2', userId: 'provider-user-2' },
      }),
    ];

    const response = await asProvider();

    expect(response.status).toBe(200);
    expect(await idsOf(response)).toEqual(['for-me-2', 'for-me-1']);
    expect(findMany.mock.calls[0][0].where).toEqual({ provider: { userId: 'provider-user-1' } });
  });

  it('does not see the bookings they made as if they were a client (they have none)', async () => {
    // A booking whose client is provider 1, but which was sent to provider 2: provider 1 is not a
    // party of it as a provider.
    db.bookings = [
      booking('client-booking', {
        clientId: 'provider-user-1',
        provider: { ...booking('x').provider, id: 'profile-2', userId: 'provider-user-2' },
      }),
    ];

    expect(await idsOf(await asProvider())).toEqual([]);
  });

  it('gets an empty page when nobody booked them', async () => {
    expect((await (await asProvider('', 'provider-user-2')).json()).total).toBe(0);
  });
});

describe('GET /api/bookings: the status filter', () => {
  beforeEach(() => {
    db.bookings = [
      booking('p1', { status: 'PENDING' }),
      booking('a1', { status: 'ACCEPTED', scheduledAt: new Date('2026-12-09T09:30:00.000Z') }),
      booking('c1', { status: 'COMPLETED', scheduledAt: new Date('2026-12-07T09:30:00.000Z') }),
    ];
  });

  it('keeps only the bookings with that status, and counts only them', async () => {
    const response = await asClient('?status=ACCEPTED');
    const body = await response.json();

    expect(body.items.map((item: { id: string }) => item.id)).toEqual(['a1']);
    expect(body.total).toBe(1);
    expect(findMany.mock.calls[0][0].where).toEqual({ clientId: 'client-1', status: 'ACCEPTED' });
    expect(count.mock.calls[0][0].where).toEqual({ clientId: 'client-1', status: 'ACCEPTED' });
  });

  it('shows every status without a filter', async () => {
    expect((await (await asClient()).json()).total).toBe(3);
  });

  it.each(['PENDING', 'ACCEPTED', 'DECLINED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])(
    'accepts %s',
    async (status) => {
      expect((await asClient(`?status=${status}`)).status).toBe(200);
    },
  );
});

describe('GET /api/bookings: order and pagination', () => {
  beforeEach(() => {
    // 25 bookings, one per hour; the latest scheduledAt is b25.
    db.bookings = Array.from({ length: 25 }, (_, index) =>
      booking(`b${index + 1}`, {
        scheduledAt: new Date(Date.UTC(2026, 11, 8, index, 0, 0)),
      }),
    );
  });

  it('puts the latest scheduledAt first', async () => {
    const ids = await idsOf(await asClient('?limit=3'));

    expect(ids).toEqual(['b25', 'b24', 'b23']);
    expect(findMany.mock.calls[0][0].orderBy[0]).toEqual({ scheduledAt: 'desc' });
  });

  it('uses page 1 and a limit of 20 by default, and sends the total', async () => {
    const body = await (await asClient()).json();

    expect(body.page).toBe(1);
    expect(body.limit).toBe(20);
    expect(body.total).toBe(25);
    expect(body.items).toHaveLength(20);
    expect(findMany.mock.calls[0][0]).toMatchObject({ skip: 0, take: 20 });
  });

  it('gives the next page, with the rest', async () => {
    const body = await (await asClient('?page=2')).json();

    expect(body.page).toBe(2);
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([
      'b5',
      'b4',
      'b3',
      'b2',
      'b1',
    ]);
    expect(findMany.mock.calls[0][0]).toMatchObject({ skip: 20, take: 20 });
  });

  it('never shows a booking twice, or loses one, across the pages', async () => {
    const seen: string[] = [];
    for (const page of [1, 2, 3]) {
      seen.push(...(await idsOf(await asClient(`?limit=10&page=${page}`))));
    }

    expect(seen).toHaveLength(25);
    expect(new Set(seen).size).toBe(25);
  });

  it('breaks a tie of scheduledAt by createdAt, then by id', async () => {
    db.bookings = [
      booking('older', { createdAt: new Date('2026-12-01T08:00:00.000Z') }),
      booking('newer', { createdAt: new Date('2026-12-02T08:00:00.000Z') }),
    ];

    expect(await idsOf(await asClient())).toEqual(['newer', 'older']);
    expect(findMany.mock.calls[0][0].orderBy).toEqual([
      { scheduledAt: 'desc' },
      { createdAt: 'desc' },
      { id: 'desc' },
    ]);
  });

  it('answers with an empty page after the last one, and the real total', async () => {
    const body = await (await asClient('?page=9')).json();

    expect(body).toMatchObject({ items: [], page: 9, limit: 20, total: 25 });
  });

  it('takes the limit asked for, up to 50', async () => {
    expect((await (await asClient('?limit=50')).json()).limit).toBe(50);
    expect(findMany.mock.calls[0][0].take).toBe(50);
  });
});

describe('GET /api/bookings: 400 VALIDATION_ERROR', () => {
  it.each([
    ['an unknown status', '?status=DONE', { status: 'Must be one of the seven booking statuses' }],
    [
      'a status in lowercase',
      '?status=pending',
      { status: 'Must be one of the seven booking statuses' },
    ],
    ['page 0', '?page=0', { page: 'Must be an integer of 1 or more' }],
    ['a negative page', '?page=-1', { page: 'Must be an integer of 1 or more' }],
    ['a decimal page', '?page=1.5', { page: 'Must be an integer of 1 or more' }],
    ['a page that is not a number', '?page=abc', { page: 'Must be an integer of 1 or more' }],
    ['limit 0', '?limit=0', { limit: 'Must be an integer of 1 or more' }],
    ['limit 51', '?limit=51', { limit: 'Must be at most 50' }],
  ])('refuses %s', async (_label, query, fields) => {
    const response = await asClient(query);

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'VALIDATION_ERROR', message: 'Some fields are invalid.', fields },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('is checked after the login: an invalid query without a token is a 401', async () => {
    expect((await get(undefined, '?page=0')).status).toBe(401);
  });
});

describe('GET /api/bookings: the answer', () => {
  it('is never cached', async () => {
    expect((await asClient()).headers.get('Cache-Control')).toBe('no-store');
    expect((await asProvider()).headers.get('Cache-Control')).toBe('no-store');
  });

  it('never sends an email or a password hash', async () => {
    db.bookings = [booking('mine')];

    const text = await (await asClient()).text();

    expect(text).not.toMatch(/email|passwordHash|password|userId/i);
  });

  it('reads the page and the total in one transaction', async () => {
    await asClient();

    expect(transaction).toHaveBeenCalledTimes(1);
    expect(transaction.mock.calls[0][0]).toHaveLength(2);
  });
});
