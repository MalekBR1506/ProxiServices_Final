import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/bookings/[id]/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with an in-memory table of bookings. The fake
// findFirst really applies the `where` it receives (the id AND the owner), so the tests check what
// the route asks the database for and what comes back.
type UserRow = Record<string, unknown>;
type Row = {
  id: string;
  clientId: string;
  provider: { id: string; userId: string; [key: string]: unknown };
  [key: string]: unknown;
};
type Where = { id?: string; clientId?: string; provider?: { userId?: string } };

const { findUnique, findFirst, db } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  db: { users: [] as UserRow[], bookings: [] as Row[] },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique }, booking: { findFirst } },
}));

const SECRET = 'test-secret-for-booking-detail-tests-0123456789abcdef';

function matches(row: Row, where: Where): boolean {
  if (where.id !== undefined && row.id !== where.id) return false;
  if (where.clientId !== undefined && row.clientId !== where.clientId) return false;
  if (where.provider?.userId !== undefined && row.provider.userId !== where.provider.userId) {
    return false;
  }
  return true;
}

function booking(id: string, over: Partial<Row> = {}): Row {
  return {
    id,
    status: 'ACCEPTED',
    clientId: 'client-1',
    scheduledAt: new Date('2026-12-08T09:30:00.000Z'),
    address: 'Rue de la République, Ben Arous',
    description: 'Fuite chauffe-eau. Vanne déjà fermée.',
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-02T08:00:00.000Z'),
    acceptedAt: new Date('2026-12-02T08:00:00.000Z'),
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
    },
    service: { id: 'service-1', title: 'Réparation chauffe-eau', priceMin: null, priceMax: null },
    photos: [],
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
  db.bookings = [booking('booking-1')];

  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((user) => user.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
  findFirst.mockReset().mockImplementation(async ({ where }) => {
    return db.bookings.find((row) => matches(row, where)) ?? null;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function get(token: string | undefined, id: string): Promise<Response> {
  return GET(
    new Request(`http://localhost/api/bookings/${id}`, {
      headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
    }),
    { params: Promise.resolve({ id }) },
  );
}

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const as = async (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN', id = 'booking-1') =>
  get(await tokenOf(userId, role), id);

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'Booking not found.' } };

describe('GET /api/bookings/[id]: the two parties', () => {
  it('gives the booking to the client who created it', async () => {
    const response = await as('client-1', 'CLIENT');

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      booking: {
        id: 'booking-1',
        status: 'ACCEPTED',
        scheduledAt: '2026-12-08T09:30:00.000Z',
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: '2026-12-02T08:00:00.000Z',
        acceptedAt: '2026-12-02T08:00:00.000Z',
        startedAt: null,
        completedAt: null,
        client: { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001' },
        provider: {
          id: 'profile-1',
          name: 'Sami Trabelsi',
          phone: '+21620000009',
          ratingAvg: 4.9,
          ratingCount: 32,
        },
        service: {
          id: 'service-1',
          title: 'Réparation chauffe-eau',
          priceMin: null,
          priceMax: null,
        },
        review: null,
        photos: [],
      },
    });
  });

  it('gives the same booking to the provider it was sent to', async () => {
    const response = await as('provider-user-1', 'PROVIDER');

    expect(response.status).toBe(200);
    expect((await response.json()).booking.id).toBe('booking-1');
  });

  it('asks the database for the id AND the owner, in one query', async () => {
    await as('client-1', 'CLIENT');
    await as('provider-user-1', 'PROVIDER');

    expect(findFirst).toHaveBeenCalledTimes(2);
    expect(findFirst.mock.calls[0][0].where).toEqual({ id: 'booking-1', clientId: 'client-1' });
    expect(findFirst.mock.calls[1][0].where).toEqual({
      id: 'booking-1',
      provider: { userId: 'provider-user-1' },
    });
  });
});

describe('GET /api/bookings/[id]: the job photos', () => {
  it('gives the before / after photos, even private ones, to the client and to the provider', async () => {
    const photos = [
      {
        id: 'photo-1',
        url: 'http://localhost/api/uploads/jobs/photo-1.jpg',
        kind: 'BEFORE',
        isPublic: false,
        createdAt: new Date('2026-12-08T09:40:00.000Z'),
      },
    ];
    db.bookings = [booking('booking-1', { status: 'COMPLETED', photos })];
    const expected = [{ ...photos[0], createdAt: '2026-12-08T09:40:00.000Z' }];

    for (const [userId, role] of [
      ['client-1', 'CLIENT'],
      ['provider-user-1', 'PROVIDER'],
    ] as const) {
      const body = await (await as(userId, role)).json();
      expect(body.booking.photos).toEqual(expected);
    }
  });
});

describe('GET /api/bookings/[id]: everybody else gets 404, not 403', () => {
  it.each([
    ['another client', 'client-2', 'CLIENT'],
    ['another provider', 'provider-user-2', 'PROVIDER'],
  ] as const)('for %s', async (_label, userId, role) => {
    const response = await as(userId, role);

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
  });

  it('does not let the provider read it as if they were its client, or the opposite', async () => {
    // The provider of booking-1 is not its client, and the client is not its provider.
    db.bookings = [booking('booking-1', { clientId: 'client-1' })];

    expect((await as('provider-user-1', 'PROVIDER', 'booking-1')).status).toBe(200);
    expect((await as('client-1', 'CLIENT', 'booking-1')).status).toBe(200);
    expect((await as('provider-user-2', 'PROVIDER', 'booking-1')).status).toBe(404);
    expect((await as('client-2', 'CLIENT', 'booking-1')).status).toBe(404);
  });

  it('gives exactly the same answer as for a booking that does not exist', async () => {
    const notMine = await as('client-2', 'CLIENT', 'booking-1');
    const unknown = await as('client-2', 'CLIENT', 'booking-that-does-not-exist');

    expect(notMine.status).toBe(unknown.status);
    expect(await notMine.json()).toEqual(await unknown.json());
    expect(notMine.headers.get('Cache-Control')).toBe(unknown.headers.get('Cache-Control'));
    expect(notMine.headers.get('Content-Type')).toBe(unknown.headers.get('Content-Type'));
  });

  it('reveals nothing of the booking in the 404', async () => {
    const text = await (await as('client-2', 'CLIENT')).text();

    expect(text).not.toMatch(/Leila|Sami|Rue de la|booking-1|ACCEPTED|\+216/);
  });

  it('is a 404 with no booking at all, whoever asks', async () => {
    db.bookings = [];

    expect((await as('client-1', 'CLIENT')).status).toBe(404);
    expect((await as('provider-user-1', 'PROVIDER')).status).toBe(404);
  });
});

describe('GET /api/bookings/[id]: login and role', () => {
  it('answers 401 without a token, and reads nothing', async () => {
    const response = await get(undefined, 'booking-1');

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' },
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('answers 403 FORBIDDEN to an admin: they are not a client or a provider', async () => {
    const response = await as('admin-1', 'ADMIN');

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: 'FORBIDDEN', message: "You don't have access to this." },
    });
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('uses the role of the database, not the one of the token', async () => {
    // A token that says CLIENT for the provider of the booking: it is read as a provider.
    const token = await tokenOf('provider-user-1', 'CLIENT');

    expect((await get(token, 'booking-1')).status).toBe(200);
    expect(findFirst.mock.calls[0][0].where).toEqual({
      id: 'booking-1',
      provider: { userId: 'provider-user-1' },
    });
  });
});

describe('GET /api/bookings/[id]: the id', () => {
  it('answers 404, without asking the database, for an id that is too long', async () => {
    const response = await as('client-1', 'CLIENT', 'a'.repeat(65));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('answers 404, without asking the database, for an empty id', async () => {
    const response = await as('client-1', 'CLIENT', '');

    expect(response.status).toBe(404);
    expect(findFirst).not.toHaveBeenCalled();
  });

  it('answers 404 for a strange id, and never builds a filter from it', async () => {
    const response = await as('client-1', 'CLIENT', '1 OR 1=1');

    expect(response.status).toBe(404);
    expect(findFirst.mock.calls[0][0].where).toEqual({ id: '1 OR 1=1', clientId: 'client-1' });
  });

  it('answers 401 before it looks at the id', async () => {
    expect((await get(undefined, 'a'.repeat(65))).status).toBe(401);
  });
});

describe('GET /api/bookings/[id]: the answer', () => {
  it('never sends an email or a password hash', async () => {
    const text = await (await as('client-1', 'CLIENT')).text();

    expect(text).not.toMatch(/email|passwordHash|password|userId/i);
  });

  it('does not hide a database error', async () => {
    findFirst.mockRejectedValue(new Error('database is down'));

    await expect(as('client-1', 'CLIENT')).rejects.toThrow('database is down');
  });
});
