import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH } from '@/app/api/bookings/[id]/status/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with an in-memory table of bookings. The fake
// really applies the `where` it receives (the id, the owner and, for the update, the status that was
// read), so the tests check what the route asks the database for and what comes back.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type UserRow = Record<string, unknown>;
type Row = {
  id: string;
  status: string;
  clientId: string;
  acceptedAt: Date | null;
  onTheWayAt: Date | null;
  etaMinutes: number | null;
  startedAt: Date | null;
  completedAt: Date | null;
  provider: { id: string; userId: string; [key: string]: unknown };
  [key: string]: unknown;
};
type Where = { id?: string; status?: string; clientId?: string; provider?: { userId?: string } };

const { findUnique, findFirst, updateMany, findUniqueOrThrow, queryRaw, notificationCreate, db } =
  vi.hoisted(() => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    queryRaw: vi.fn(),
    notificationCreate: vi.fn(),
    db: {
      users: [] as UserRow[],
      bookings: [] as Row[],
      notifications: [] as {
        userId: string;
        type: string;
        title: string;
        body: string;
        data: unknown;
      }[],
      // Runs inside the transaction, just before the update: simulates somebody else's change.
      beforeUpdate: undefined as undefined | (() => void),
    },
  }));
// Expiry has its own tests (expire.test.ts).
vi.mock('@/lib/booking/expire', () => ({ expireRequests: vi.fn() }));

vi.mock('@/lib/prisma', () => {
  const tx = {
    booking: { findFirst, updateMany, findUniqueOrThrow },
    notification: { create: notificationCreate },
    // Read to know if the client turned this update off: these fake users turned nothing off.
    user: { findUnique },
    $queryRaw: queryRaw,
  };
  return {
    prisma: {
      user: { findUnique },
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const SECRET = 'test-secret-for-booking-status-tests-0123456789abcdef';
const NOW = new Date('2026-12-07T10:00:00.000Z');

function matches(row: Row, where: Where): boolean {
  if (where.id !== undefined && row.id !== where.id) return false;
  if (where.status !== undefined && row.status !== where.status) return false;
  if (where.clientId !== undefined && row.clientId !== where.clientId) return false;
  if (where.provider?.userId !== undefined && row.provider.userId !== where.provider.userId) {
    return false;
  }
  return true;
}

function booking(status: string, over: Partial<Row> = {}): Row {
  return {
    id: 'booking-1',
    status,
    clientId: 'client-1',
    scheduledAt: new Date('2026-12-08T09:30:00.000Z'),
    address: 'Rue de la République, Ben Arous',
    description: 'Fuite chauffe-eau. Vanne déjà fermée.',
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-02T08:00:00.000Z'),
    acceptedAt: null,
    onTheWayAt: null,
    etaMinutes: null,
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
    service: null,
    ...over,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('JWT_SECRET', SECRET);
  db.beforeUpdate = undefined;
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
    { id: 'provider-user-2', name: 'Nadia Ben Ali', phone: '+21620000004', role: 'PROVIDER' },
    { id: 'admin-1', name: 'Admin', phone: '+21620000005', role: 'ADMIN' },
  ];
  db.bookings = [booking('PENDING')];
  db.notifications = [];
  notificationCreate.mockReset().mockImplementation(async ({ data }) => {
    db.notifications.push(data);
    return data;
  });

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
    const row = db.bookings.find((candidate) => matches(candidate, where));
    return row
      ? {
          status: row.status,
          scheduledAt: row.scheduledAt,
          latitude: row.latitude ?? null,
          longitude: row.longitude ?? null,
        }
      : null;
  });
  updateMany.mockReset().mockImplementation(async ({ where, data }) => {
    db.beforeUpdate?.();
    const row = db.bookings.find((candidate) => matches(candidate, where));
    if (!row) return { count: 0 };
    Object.assign(row, data, { updatedAt: new Date() });
    return { count: 1 };
  });
  // The locking read of the current status, used when the booking changed during the request. The
  // only value of the template is the id of the booking.
  queryRaw.mockReset().mockImplementation(async (_strings: unknown, id: string) => {
    const row = db.bookings.find((candidate) => candidate.id === id);
    return row ? [{ status: row.status }] : [];
  });
  findUniqueOrThrow.mockReset().mockImplementation(async ({ where }) => {
    const row = db.bookings.find((candidate) => candidate.id === where.id);
    if (!row) throw new Error('not found');
    return row;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function patch(token: string | undefined, id: string, body: unknown): Promise<Response> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token !== undefined) headers.Authorization = `Bearer ${token}`;
  return PATCH(
    new Request(`http://localhost/api/bookings/${id}/status`, {
      method: 'PATCH',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

const as = async (userId: string, role: Role, status: unknown, id = 'booking-1') =>
  patch(await signToken({ userId, role }), id, { status });
const asClient = (status: unknown) => as('client-1', 'CLIENT', status);
const asProvider = (status: unknown) => as('provider-user-1', 'PROVIDER', status);

const NOT_FOUND = { error: { code: 'NOT_FOUND', message: 'Booking not found.' } };
// The 409 answer: the contract shape, and `from` (the status of the booking now) and `to` (the status
// that was asked for).
const invalidTransition = (from: string, to: string) => ({
  error: {
    code: 'INVALID_TRANSITION',
    message: 'The booking cannot change to this status from its current status.',
    from,
    to,
  },
});

describe('PATCH /api/bookings/[id]/status: the allowed changes', () => {
  it.each([
    ['PENDING', 'ACCEPTED', 'PROVIDER', 'acceptedAt'],
    ['PENDING', 'DECLINED', 'PROVIDER', undefined],
    ['PENDING', 'CANCELLED', 'CLIENT', undefined],
    ['ACCEPTED', 'ON_THE_WAY', 'PROVIDER', 'onTheWayAt'],
    ['ACCEPTED', 'IN_PROGRESS', 'PROVIDER', 'startedAt'],
    ['ACCEPTED', 'CANCELLED', 'CLIENT', undefined],
    ['ON_THE_WAY', 'IN_PROGRESS', 'PROVIDER', 'startedAt'],
    ['ON_THE_WAY', 'CANCELLED', 'CLIENT', undefined],
    ['IN_PROGRESS', 'COMPLETED', 'PROVIDER', 'completedAt'],
  ] as const)('%s to %s by the %s: 200, with the date %s', async (from, to, role, dateField) => {
    // A job can only be started from the day of the booking.
    db.bookings = [booking(from, { scheduledAt: NOW })];

    const response = role === 'PROVIDER' ? await asProvider(to) : await asClient(to);

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const { booking: body } = await response.json();
    expect(body.id).toBe('booking-1');
    expect(body.status).toBe(to);
    expect(db.bookings[0].status).toBe(to);
    for (const field of ['acceptedAt', 'onTheWayAt', 'startedAt', 'completedAt'] as const) {
      expect(body[field]).toBe(field === dateField ? NOW.toISOString() : null);
    }
  });

  it('answers with the full booking object, in the shape of the contract', async () => {
    const response = await asProvider('ACCEPTED');

    expect(await response.json()).toEqual({
      booking: {
        id: 'booking-1',
        status: 'ACCEPTED',
        scheduledAt: '2026-12-08T09:30:00.000Z',
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        createdAt: '2026-12-01T08:00:00.000Z',
        updatedAt: NOW.toISOString(),
        acceptedAt: NOW.toISOString(),
        onTheWayAt: null,
        etaMinutes: null,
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
        categorySlug: null,
        service: null,
        review: null,
      },
    });
  });

  it('writes only if the status is still the one that was read, and only the status and its date', async () => {
    await asProvider('ACCEPTED');

    expect(updateMany).toHaveBeenCalledTimes(1);
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'booking-1', status: 'PENDING' },
      data: { status: 'ACCEPTED', acceptedAt: NOW },
    });
  });

  it('looks the booking up with the caller as owner, never with a value of the body', async () => {
    await asProvider('ACCEPTED');

    expect(findFirst.mock.calls[0][0].where).toEqual({
      id: 'booking-1',
      provider: { userId: 'provider-user-1' },
    });
  });

  it('ignores other fields of the body', async () => {
    const token = await signToken({ userId: 'provider-user-1', role: 'PROVIDER' });

    const response = await patch(token, 'booking-1', {
      status: 'ACCEPTED',
      clientId: 'client-2',
      address: 'elsewhere',
    });

    expect(response.status).toBe(200);
    expect(updateMany.mock.calls[0][0].data).toEqual({ status: 'ACCEPTED', acceptedAt: NOW });
  });
});

describe('PATCH /api/bookings/[id]/status: 401 and 403', () => {
  it('answers 401 without a token, and does not touch the database', async () => {
    const response = await patch(undefined, 'booking-1', { status: 'ACCEPTED' });

    expect(response.status).toBe(401);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('answers 403 to an admin, for every status', async () => {
    for (const status of ['ACCEPTED', 'CANCELLED']) {
      const response = await as('admin-1', 'ADMIN', status);

      expect(response.status).toBe(403);
    }
    expect(updateMany).not.toHaveBeenCalled();
  });

  it.each(['ACCEPTED', 'ON_THE_WAY', 'DECLINED', 'IN_PROGRESS', 'COMPLETED'])(
    'answers 403 to a client who asks for %s, even on their own booking',
    async (status) => {
      const response = await asClient(status);

      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('FORBIDDEN');
      expect(db.bookings[0].status).toBe('PENDING');
      expect(updateMany).not.toHaveBeenCalled();
    },
  );

  it('answers 403 to a provider who asks for CANCELLED: only the client cancels', async () => {
    const response = await asProvider('CANCELLED');

    expect(response.status).toBe(403);
    expect(db.bookings[0].status).toBe('PENDING');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('tells nothing about the booking: a client asking for ACCEPTED gets the same 403 for an unknown id', async () => {
    const known = await asClient('ACCEPTED');
    const unknown = await as('client-1', 'CLIENT', 'ACCEPTED', 'nope');

    expect(unknown.status).toBe(403);
    expect(await unknown.json()).toEqual(await known.json());
  });
});

describe('PATCH /api/bookings/[id]/status: 404, the booking is not the caller', () => {
  it('answers 404 to the provider of another booking', async () => {
    const response = await as('provider-user-2', 'PROVIDER', 'ACCEPTED');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
    expect(db.bookings[0].status).toBe('PENDING');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('answers 404 to another client who tries to cancel', async () => {
    const response = await as('client-2', 'CLIENT', 'CANCELLED');

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual(NOT_FOUND);
    expect(db.bookings[0].status).toBe('PENDING');
  });

  it('gives the same answer for an unknown id, an empty one and a too long one', async () => {
    const token = await signToken({ userId: 'provider-user-1', role: 'PROVIDER' });
    const stranger = await as('provider-user-2', 'PROVIDER', 'ACCEPTED');

    for (const id of ['nope', 'a'.repeat(65), ' ']) {
      const response = await patch(token, id, { status: 'ACCEPTED' });

      expect(response.status).toBe(404);
      expect(await response.json()).toEqual(await stranger.clone().json());
    }
  });
});

describe('PATCH /api/bookings/[id]/status: 409, the lifecycle refuses the change', () => {
  it.each([
    ['PENDING', 'COMPLETED', 'PROVIDER'],
    ['PENDING', 'IN_PROGRESS', 'PROVIDER'],
    ['ACCEPTED', 'ACCEPTED', 'PROVIDER'],
    ['ACCEPTED', 'DECLINED', 'PROVIDER'],
    ['ACCEPTED', 'COMPLETED', 'PROVIDER'],
    ['IN_PROGRESS', 'ACCEPTED', 'PROVIDER'],
    ['IN_PROGRESS', 'CANCELLED', 'CLIENT'],
    ['DECLINED', 'ACCEPTED', 'PROVIDER'],
    ['DECLINED', 'CANCELLED', 'CLIENT'],
    ['CANCELLED', 'CANCELLED', 'CLIENT'],
    ['CANCELLED', 'ACCEPTED', 'PROVIDER'],
    ['COMPLETED', 'CANCELLED', 'CLIENT'],
    ['COMPLETED', 'COMPLETED', 'PROVIDER'],
  ] as const)('%s to %s by the %s: INVALID_TRANSITION, nothing changes', async (from, to, role) => {
    db.bookings = [booking(from)];

    const response = role === 'PROVIDER' ? await asProvider(to) : await asClient(to);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(invalidTransition(from, to));
    expect(db.bookings[0].status).toBe(from);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('answers 409 and changes nothing when the booking changed between the read and the write', async () => {
    // The provider asks to accept a PENDING booking; just before the write, the client cancels it.
    db.beforeUpdate = () => {
      db.bookings[0].status = 'CANCELLED';
    };

    const response = await asProvider('ACCEPTED');

    expect(response.status).toBe(409);
    // `from` is the status of the booking NOW (CANCELLED), not the PENDING that was read first.
    expect(await response.json()).toEqual(invalidTransition('CANCELLED', 'ACCEPTED'));
    expect(db.bookings[0].status).toBe('CANCELLED');
    expect(db.bookings[0].acceptedAt).toBeNull();
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('never reads the status again when the change is simply not allowed: no extra query', async () => {
    db.bookings = [booking('COMPLETED')];

    await asClient('CANCELLED');

    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('says what the booking is now, and what was asked, in the answer', async () => {
    db.bookings = [booking('COMPLETED')];

    const body = await (await asClient('CANCELLED')).json();

    expect(body.error).toMatchObject({
      code: 'INVALID_TRANSITION',
      from: 'COMPLETED',
      to: 'CANCELLED',
    });
  });

  it('gives a 404, never a 409, to somebody who is not part of the booking', async () => {
    db.bookings = [booking('COMPLETED')];

    for (const response of [
      await as('client-2', 'CLIENT', 'CANCELLED'),
      await as('provider-user-2', 'PROVIDER', 'IN_PROGRESS'),
    ]) {
      expect(response.status).toBe(404);
      expect(JSON.stringify(await response.json())).not.toMatch(/COMPLETED|from/);
    }
  });
});

describe('PATCH /api/bookings/[id]/status: a request that expired', () => {
  it.each(['ACCEPTED', 'DECLINED'])('answers 409 REQUEST_EXPIRED to %s', async (status) => {
    db.bookings = [booking('EXPIRED')];

    const response = await asProvider(status);

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('REQUEST_EXPIRED');
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/bookings/[id]/status: 400, the body', () => {
  async function fieldsOf(response: Response) {
    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    return body.error.fields as Record<string, string>;
  }

  it('refuses a missing status', async () => {
    expect(await fieldsOf(await asProvider(undefined))).toEqual({ status: 'Required' });
  });

  it.each(['PENDING', 'accepted', 'DONE', '', 42, null, ['ACCEPTED']])(
    'refuses the status %j',
    async (status) => {
      const fields = await fieldsOf(await asProvider(status));

      expect(Object.keys(fields)).toEqual(['status']);
    },
  );

  it('refuses a body that is not JSON, or not an object', async () => {
    const token = await signToken({ userId: 'provider-user-1', role: 'PROVIDER' });

    for (const body of ['not json', '', '[]', '"ACCEPTED"']) {
      expect((await patch(token, 'booking-1', body)).status).toBe(400);
    }
    expect(updateMany).not.toHaveBeenCalled();
  });
});

describe('PATCH /api/bookings/[id]/status: the notifications', () => {
  // Who is told, and what, for each change (docs/api-contract.md, "Notifications").
  it.each([
    [
      'PENDING',
      'ACCEPTED',
      'PROVIDER',
      'client-1',
      'BOOKING_ACCEPTED',
      'Sami Trabelsi a accepté votre demande.',
    ],
    [
      'PENDING',
      'DECLINED',
      'PROVIDER',
      'client-1',
      'BOOKING_DECLINED',
      'Sami Trabelsi a refusé votre demande.',
    ],
    [
      'ACCEPTED',
      'IN_PROGRESS',
      'PROVIDER',
      'client-1',
      'BOOKING_STARTED',
      'Sami Trabelsi a commencé le travail.',
    ],
    [
      'IN_PROGRESS',
      'COMPLETED',
      'PROVIDER',
      'client-1',
      'BOOKING_COMPLETED',
      'Sami Trabelsi a terminé le travail.',
    ],
    [
      'PENDING',
      'CANCELLED',
      'CLIENT',
      'provider-user-1',
      'BOOKING_CANCELLED',
      'Leila K. a annulé la réservation.',
    ],
    [
      'ACCEPTED',
      'CANCELLED',
      'CLIENT',
      'provider-user-1',
      'BOOKING_CANCELLED',
      'Leila K. a annulé la réservation.',
    ],
  ] as const)('%s to %s by the %s tells %s: %s', async (from, to, role, recipient, type, text) => {
    db.bookings = [booking(from, { scheduledAt: NOW })];

    const response = role === 'PROVIDER' ? await asProvider(to) : await asClient(to);

    expect(response.status).toBe(200);
    expect(db.notifications).toHaveLength(1);
    expect(db.notifications[0]).toMatchObject({
      userId: recipient,
      type,
      body: text,
      data: { bookingId: 'booking-1' },
    });
    expect(db.notifications[0].title).not.toBe('');
  });

  it('tells the other party, never the person who made the change', async () => {
    db.bookings = [booking('PENDING')];
    await asProvider('ACCEPTED');
    expect(db.notifications[0].userId).not.toBe('provider-user-1');
  });

  it('creates nothing for a change that is refused', async () => {
    // 409: not allowed from this status
    db.bookings = [booking('COMPLETED')];
    expect((await asProvider('ACCEPTED')).status).toBe(409);
    // 403: this role can never ask for that status
    db.bookings = [booking('PENDING')];
    expect((await asClient('ACCEPTED')).status).toBe(403);
    // 404: not the booking of this user
    expect((await as('client-2', 'CLIENT', 'CANCELLED')).status).toBe(404);
    // 400: not a status
    expect((await asProvider('FLYING')).status).toBe(400);

    expect(db.notifications).toEqual([]);
    expect(notificationCreate).not.toHaveBeenCalled();
  });

  it('creates nothing when somebody else changed the booking in between', async () => {
    db.bookings = [booking('PENDING')];
    db.beforeUpdate = () => {
      db.bookings[0].status = 'CANCELLED';
    };

    expect((await asProvider('ACCEPTED')).status).toBe(409);

    expect(db.notifications).toEqual([]);
  });

  it('does not hide an error of the notification', async () => {
    notificationCreate.mockRejectedValueOnce(new Error('notifications are down'));
    await expect(asProvider('ACCEPTED')).rejects.toThrow('notifications are down');
  });
});

describe('PATCH /api/bookings/[id]/status: starting before the day of the booking', () => {
  // NOW is 7 December, 11:00 in Tunisia.
  it.each([
    ['the day after', '2026-12-08T09:30:00.000Z'],
    ['00:00 of the next day in Tunisia', '2026-12-07T23:00:00.000Z'],
  ])('refuses a job booked for %s: 409 BOOKING_TOO_EARLY', async (_name, at) => {
    db.bookings = [booking('ACCEPTED', { scheduledAt: new Date(at) })];

    const response = await asProvider('IN_PROGRESS');

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('BOOKING_TOO_EARLY');
    expect(db.bookings[0].status).toBe('ACCEPTED');
    expect(updateMany).not.toHaveBeenCalled();
    expect(db.notifications).toEqual([]);
  });

  it.each([
    ['later the same day', '2026-12-07T22:59:00.000Z'],
    ['an earlier day', '2026-12-05T09:30:00.000Z'],
  ])('starts a job booked for %s', async (_name, at) => {
    db.bookings = [booking('ACCEPTED', { scheduledAt: new Date(at) })];

    expect((await asProvider('IN_PROGRESS')).status).toBe(200);
  });

  it('keeps INVALID_TRANSITION for a booking that can not be started at all', async () => {
    db.bookings = [booking('PENDING')];

    const response = await asProvider('IN_PROGRESS');

    expect((await response.json()).error.code).toBe('INVALID_TRANSITION');
  });
});

describe('PATCH /api/bookings/[id]/status: the phone of the client', () => {
  it.each([
    ['ACCEPTED', '+21620000001'],
    ['DECLINED', null],
  ])('after %s the answer has client.phone %s', async (to, phone) => {
    const response = await asProvider(to);

    expect((await response.json()).booking.client.phone).toBe(phone);
  });
});

describe('PATCH /api/bookings/[id]/status: the provider is on the way', () => {
  // Ben Arous (the client) and Tunis centre (the provider) are about 7 km apart in a straight line.
  const CLIENT_POINT = { latitude: 36.7531, longitude: 10.2189 };
  const PROVIDER_POINT = { latitude: 36.8065, longitude: 10.1815 };

  const leave = async (body: Record<string, unknown> = {}) => {
    const token = await signToken({ userId: 'provider-user-1', role: 'PROVIDER' });
    return patch(token, 'booking-1', { status: 'ON_THE_WAY', ...body });
  };

  function accepted(over: Partial<Row> = {}) {
    db.bookings = [booking('ACCEPTED', { scheduledAt: NOW, ...CLIENT_POINT, ...over })];
  }

  it('stores the moment and the minutes, computed from both points', async () => {
    accepted();

    const response = await leave(PROVIDER_POINT);

    expect(response.status).toBe(200);
    const data = updateMany.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'ON_THE_WAY', onTheWayAt: NOW });
    expect(Number.isInteger(data.etaMinutes)).toBe(true);
    expect(data.etaMinutes).toBeGreaterThanOrEqual(10);
    expect(data.etaMinutes).toBeLessThanOrEqual(25);
    const { booking: body } = await response.json();
    expect(body.etaMinutes).toBe(data.etaMinutes);
    expect(body.onTheWayAt).toBe(NOW.toISOString());
  });

  it('never gives the points back: the booking object has no latitude or longitude', async () => {
    accepted();

    const { booking: body } = await (await leave(PROVIDER_POINT)).json();

    expect(body).not.toHaveProperty('latitude');
    expect(body).not.toHaveProperty('longitude');
  });

  it.each([
    ['without a position of the provider', {}, CLIENT_POINT],
    ['with no point for the client', PROVIDER_POINT, { latitude: null, longitude: null }],
  ])('changes the status without a time %s', async (_name, body, clientPoint) => {
    accepted(clientPoint);

    const response = await leave(body);

    expect(response.status).toBe(200);
    expect(updateMany.mock.calls[0][0].data).toEqual({
      status: 'ON_THE_WAY',
      onTheWayAt: NOW,
      etaMinutes: null,
    });
    expect((await response.json()).booking.etaMinutes).toBeNull();
  });

  it('tells the client the minutes, and keeps them in the data of the notification', async () => {
    accepted();

    await leave(PROVIDER_POINT);

    const minutes = updateMany.mock.calls[0][0].data.etaMinutes;
    expect(db.notifications).toEqual([
      {
        userId: 'client-1',
        type: 'BOOKING_ON_THE_WAY',
        title: 'Votre artisan est en route',
        body: `Sami Trabelsi arrive dans ${minutes} min.`,
        data: { bookingId: 'booking-1', etaMinutes: minutes },
      },
    ]);
  });

  it('tells the client without a time when none is known', async () => {
    accepted();

    await leave();

    expect(db.notifications).toEqual([
      {
        userId: 'client-1',
        type: 'BOOKING_ON_THE_WAY',
        title: 'Votre artisan est en route',
        body: 'Sami Trabelsi est en route.',
        data: { bookingId: 'booking-1' },
      },
    ]);
  });

  it('does not notify when the change is refused', async () => {
    db.bookings = [booking('PENDING', { scheduledAt: NOW })];

    expect((await leave(PROVIDER_POINT)).status).toBe(409);
    expect(db.notifications).toEqual([]);
  });

  it('refuses a job booked for tomorrow: 409 BOOKING_TOO_EARLY', async () => {
    accepted({ scheduledAt: new Date('2026-12-08T09:30:00.000Z') });

    const response = await leave(PROVIDER_POINT);

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('BOOKING_TOO_EARLY');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it.each(['PENDING', 'ON_THE_WAY', 'IN_PROGRESS', 'COMPLETED'])(
    'answers 409 INVALID_TRANSITION from %s',
    async (from) => {
      db.bookings = [booking(from, { scheduledAt: NOW, ...CLIENT_POINT })];

      const response = await leave(PROVIDER_POINT);

      expect(response.status).toBe(409);
      expect(await response.json()).toEqual(invalidTransition(from, 'ON_THE_WAY'));
    },
  );

  it('does not read the position for the other statuses', async () => {
    db.bookings = [booking('ON_THE_WAY', { scheduledAt: NOW, ...CLIENT_POINT })];

    await asProvider('IN_PROGRESS');

    expect(updateMany.mock.calls[0][0].data).toEqual({ status: 'IN_PROGRESS', startedAt: NOW });
  });

  it('lets the client cancel while the provider is on the way, and tells the provider', async () => {
    db.bookings = [booking('ON_THE_WAY', { scheduledAt: NOW })];

    const response = await asClient('CANCELLED');

    expect(response.status).toBe(200);
    expect(db.notifications.map((item) => [item.userId, item.type])).toEqual([
      ['provider-user-1', 'BOOKING_CANCELLED'],
    ]);
  });

  it('shows the phone of the client while the provider is on the way', async () => {
    accepted();

    const { booking: body } = await (await leave(PROVIDER_POINT)).json();

    expect(body.client.phone).toBe('+21620000001');
  });

  describe('the position in the body', () => {
    const fieldsOf = async (response: Response) => {
      expect(response.status).toBe(400);
      return (await response.json()).error.fields as Record<string, string>;
    };

    it.each([
      [
        'a latitude without a longitude',
        { latitude: 36.8 },
        { longitude: 'Required with latitude' },
      ],
      [
        'a longitude without a latitude',
        { longitude: 10.2 },
        { latitude: 'Required with longitude' },
      ],
      [
        'a latitude over 90',
        { latitude: 91, longitude: 10 },
        { latitude: 'Must be between -90 and 90' },
      ],
      [
        'a longitude under -180',
        { latitude: 36, longitude: -181 },
        { longitude: 'Must be between -180 and 180' },
      ],
      [
        'a latitude that is a text',
        { latitude: '36.8', longitude: 10 },
        { latitude: 'Must be a number' },
      ],
    ])('refuses %s', async (_name, body, fields) => {
      accepted();

      expect(await fieldsOf(await leave(body))).toEqual(fields);
      expect(updateMany).not.toHaveBeenCalled();
    });
  });
});
