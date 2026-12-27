import { Prisma } from '@/app/generated/prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/bookings/route';
import { BLOCKING_STATUSES } from '@/lib/booking/create';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake with an in-memory store. `calls` records the order
// of the queries of the transaction, to check that the provider is locked before anything else.
type Row = Record<string, unknown>;
const {
  findUnique,
  queryRaw,
  serviceFindFirst,
  bookingFindFirst,
  bookingCreate,
  notificationCreate,
  transaction,
  db,
} = vi.hoisted(() => ({
  findUnique: vi.fn(),
  queryRaw: vi.fn(),
  serviceFindFirst: vi.fn(),
  bookingFindFirst: vi.fn(),
  bookingCreate: vi.fn(),
  notificationCreate: vi.fn(),
  transaction: vi.fn(),
  db: {
    users: [] as Row[],
    providers: [] as Row[],
    services: [] as Row[],
    bookings: [] as Row[],
    notifications: [] as Row[],
    calls: [] as string[],
  },
}));
// Expiry has its own tests (expire.test.ts).
vi.mock('@/lib/booking/expire', () => ({ expireRequests: vi.fn() }));

vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique }, $transaction: transaction },
}));

const SECRET = 'test-secret-for-create-booking-tests-0123456789abcdef';
const NOW = new Date('2026-12-06T10:00:00.000Z');
const SLOT = '2026-12-08T09:30:00.000Z';

const body = {
  providerId: 'provider-1',
  serviceId: 'service-1',
  scheduledAt: SLOT,
  address: 'Rue de la République, Ben Arous',
  description: 'Fuite chauffe-eau. Vanne déjà fermée.',
};

const FORBIDDEN = { error: { code: 'FORBIDDEN', message: "You don't have access to this." } };
const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('JWT_SECRET', SECRET);

  db.calls = [];
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
  ];
  db.providers = [
    {
      id: 'provider-1',
      status: 'APPROVED',
      phone: '+21620000009',
      ratingAvg: 4.9,
      ratingCount: 32,
    },
    { id: 'provider-2', status: 'APPROVED', phone: '+21620000008', ratingAvg: 4, ratingCount: 2 },
    {
      id: 'provider-pending',
      status: 'PENDING',
      phone: '+21620000007',
      ratingAvg: 0,
      ratingCount: 0,
    },
    {
      id: 'provider-suspended',
      status: 'SUSPENDED',
      phone: '+21620000006',
      ratingAvg: 0,
      ratingCount: 0,
    },
  ];
  db.services = [
    {
      id: 'service-1',
      providerId: 'provider-1',
      title: 'Réparation chauffe-eau',
      priceMin: new Prisma.Decimal('40'),
      priceMax: new Prisma.Decimal('90.5'),
      category: { slug: 'plumbing' },
    },
    {
      id: 'service-2',
      providerId: 'provider-2',
      title: 'Peinture',
      priceMin: null,
      priceMax: null,
      category: { slug: 'plumbing' },
    },
  ];
  db.bookings = [];
  db.notifications = [];
  notificationCreate.mockReset().mockImplementation(async ({ data }) => {
    db.calls.push('notify');
    db.notifications.push(data);
    return data;
  });

  // Users, for the guard: the answer only holds the fields asked for by `select`.
  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((user) => user.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });

  // The lock of the provider: only an APPROVED provider is found.
  queryRaw.mockReset().mockImplementation(async (strings: TemplateStringsArray, id: string) => {
    db.calls.push(`lock:${strings.join('?').replaceAll(/\s+/g, ' ').trim()}`);
    return db.providers
      .filter((p) => p.id === id && p.status === 'APPROVED')
      .map((p) => ({ id: p.id }));
  });
  serviceFindFirst.mockReset().mockImplementation(async ({ where }) => {
    db.calls.push('service');
    const row = db.services.find((s) => s.id === where.id && s.providerId === where.providerId);
    return row ? { id: row.id } : null;
  });
  bookingFindFirst.mockReset().mockImplementation(async ({ where }) => {
    db.calls.push('slot');
    const row = db.bookings.find(
      (b) =>
        b.providerId === where.providerId &&
        (b.scheduledAt as Date).getTime() === (where.scheduledAt as Date).getTime() &&
        (where.status.in as string[]).includes(b.status as string),
    );
    return row ? { id: row.id } : null;
  });
  bookingCreate.mockReset().mockImplementation(async ({ data }) => {
    db.calls.push('create');
    const provider = db.providers.find((p) => p.id === data.providerId)!;
    const client = db.users.find((u) => u.id === data.clientId)!;
    const service = db.services.find((s) => s.id === data.serviceId);
    const row = {
      id: 'booking-new',
      ...data,
      acceptedAt: null,
      startedAt: null,
      completedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
      client: { id: client.id, name: client.name, phone: client.phone },
      provider: {
        id: provider.id,
        userId: 'provider-user-1',
        phone: provider.phone,
        ratingAvg: provider.ratingAvg,
        ratingCount: provider.ratingCount,
        user: { name: 'Sami Trabelsi' },
        categories: [],
      },
      service: service ?? null,
    };
    db.bookings.push(row);
    return row;
  });
  transaction.mockReset().mockImplementation(async (callback) =>
    callback({
      $queryRaw: queryRaw,
      service: { findFirst: serviceFindFirst },
      booking: { findFirst: bookingFindFirst, create: bookingCreate },
      notification: { create: notificationCreate },
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function post(token: string | undefined, payload: unknown): Promise<Response> {
  return POST(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
      },
      body: typeof payload === 'string' ? payload : JSON.stringify(payload),
    }),
  );
}

const clientToken = (userId = 'client-1') => signToken({ userId, role: 'CLIENT' });
const providerToken = () => signToken({ userId: 'provider-user-1', role: 'PROVIDER' });
const asClient = async (payload: unknown) => post(await clientToken(), payload);

describe('POST /api/bookings: who can call it', () => {
  it('answers 401 without a token, and does nothing', async () => {
    const response = await post(undefined, body);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(UNAUTHENTICATED);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('answers 403 FORBIDDEN to a provider, and creates nothing', async () => {
    const response = await post(await providerToken(), body);

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual(FORBIDDEN);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(transaction).not.toHaveBeenCalled();
  });

  it('uses the role of the database, not the one of the token', async () => {
    // A token that says CLIENT for a user who is a provider in the database.
    const token = await signToken({ userId: 'provider-user-1', role: 'CLIENT' });

    expect((await post(token, body)).status).toBe(403);
  });
});

describe('POST /api/bookings: success', () => {
  it('answers 201 with the booking object of the contract, PENDING', async () => {
    const response = await asClient(body);

    expect(response.status).toBe(201);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      booking: {
        id: 'booking-new',
        status: 'PENDING',
        scheduledAt: SLOT,
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        urgent: false,
        createdAt: NOW.toISOString(),
        updatedAt: NOW.toISOString(),
        acceptedAt: null,
        startedAt: null,
        completedAt: null,
        // No phone before the provider accepts.
        client: { id: 'client-1', name: 'Leila Karoui', phone: null },
        provider: {
          id: 'provider-1',
          name: 'Sami Trabelsi',
          phone: '+21620000009',
          ratingAvg: 4.9,
          ratingCount: 32,
        },
        categorySlug: 'plumbing',
        service: {
          id: 'service-1',
          title: 'Réparation chauffe-eau',
          priceMin: '40.000',
          priceMax: '90.500',
        },
        review: null,
      },
    });
  });

  it('creates the booking for the logged-in client, with the trimmed text', async () => {
    await asClient({
      ...body,
      address: '  Rue de la République  ',
      description: `  ${body.description} `,
    });

    expect(bookingCreate).toHaveBeenCalledTimes(1);
    expect(bookingCreate.mock.calls[0][0].data).toEqual({
      clientId: 'client-1',
      providerId: 'provider-1',
      serviceId: 'service-1',
      scheduledAt: new Date(SLOT),
      address: 'Rue de la République',
      description: body.description,
      urgent: false,
      status: 'PENDING',
    });
  });

  describe('an urgent request', () => {
    const { scheduledAt: _slot, ...withoutSlot } = body;
    void _slot;

    it('is created for now, with no slot, and says it is urgent', async () => {
      const response = await asClient({ ...withoutSlot, urgent: true });
      const { booking } = await response.json();

      expect(response.status).toBe(201);
      expect(booking.urgent).toBe(true);
      expect(booking.scheduledAt).toBe(NOW.toISOString());
      expect(bookingCreate.mock.calls[0][0].data).toMatchObject({
        urgent: true,
        scheduledAt: NOW,
        status: 'PENDING',
      });
    });

    it('does not check whether the time is taken', async () => {
      await asClient({ ...withoutSlot, urgent: true });

      expect(bookingFindFirst).not.toHaveBeenCalled();
    });

    it('is refused with 400 VALIDATION_ERROR when it also sends a slot', async () => {
      const response = await asClient({ ...body, urgent: true });

      expect(response.status).toBe(400);
      expect((await response.json()).error.fields.scheduledAt).toBeDefined();
      expect(bookingCreate).not.toHaveBeenCalled();
    });

    it.each([
      ['before 07:00', '2026-12-06T05:59:00.000Z'],
      ['at 20:00', '2026-12-06T19:00:00.000Z'],
      ['at night', '2026-12-06T22:30:00.000Z'],
    ])('is refused with 400 OUTSIDE_HOURS %s (Tunisia time)', async (_label, now) => {
      vi.setSystemTime(new Date(now));

      const response = await asClient({ ...withoutSlot, urgent: true });

      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('OUTSIDE_HOURS');
      expect(bookingCreate).not.toHaveBeenCalled();
    });

    it('is accepted from 07:00 and until 19:59 (Tunisia time)', async () => {
      for (const now of ['2026-12-06T06:00:00.000Z', '2026-12-06T18:59:00.000Z']) {
        vi.setSystemTime(new Date(now));
        expect((await asClient({ ...withoutSlot, urgent: true })).status).toBe(201);
      }
    });
  });

  it('books without a service: the service is null', async () => {
    const { serviceId: _service, ...withoutService } = body;
    void _service;

    const response = await asClient(withoutService);
    const { booking } = await response.json();

    expect(response.status).toBe(201);
    expect(booking.service).toBeNull();
    expect(bookingCreate.mock.calls[0][0].data.serviceId).toBeNull();
    expect(serviceFindFirst).not.toHaveBeenCalled();
  });

  it('shows a service without prices as null prices', async () => {
    const response = await asClient({
      ...body,
      providerId: 'provider-2',
      serviceId: 'service-2',
    });

    expect((await response.json()).booking.service).toEqual({
      id: 'service-2',
      title: 'Peinture',
      priceMin: null,
      priceMax: null,
    });
  });

  it('ignores the client, the status and the id of the body', async () => {
    await asClient({
      ...body,
      clientId: 'client-2',
      status: 'COMPLETED',
      id: 'forced-id',
      acceptedAt: SLOT,
    });

    const { data } = bookingCreate.mock.calls[0][0];
    expect(data.clientId).toBe('client-1');
    expect(data.status).toBe('PENDING');
    expect(data).not.toHaveProperty('id');
    expect(data).not.toHaveProperty('acceptedAt');
  });

  it('never sends the email or the password hash of anybody', async () => {
    const text = await (await asClient(body)).text();

    expect(text).not.toMatch(/email|passwordHash|password/i);
  });
});

describe('POST /api/bookings: 400 VALIDATION_ERROR', () => {
  it.each([
    ['a day in the past', '2026-12-01T09:30:00.000Z', 'OUT_OF_RANGE'],
    ['a day too far ahead', '2027-01-04T09:30:00.000Z', 'OUT_OF_RANGE'],
    ['a night hour', '2026-12-08T01:00:00.000Z', 'INVALID_SLOT'],
    ['a minute off the half hour', '2026-12-08T09:15:00.000Z', 'INVALID_SLOT'],
  ])('refuses %s and creates nothing', async (_name, scheduledAt, code) => {
    const response = await asClient({ ...body, scheduledAt });

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await response.json()).error.code).toBe(code);
    expect(transaction).not.toHaveBeenCalled();
  });

  it('reports the invalid fields and creates nothing', async () => {
    const response = await asClient({
      ...body,
      scheduledAt: 'tomorrow',
      address: 'abc',
    });

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: {
          scheduledAt: 'Must be a valid ISO 8601 date',
          address: 'Must be at least 5 characters',
        },
      },
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('refuses a body that is not valid JSON, empty, or not an object', async () => {
    for (const raw of ['{not json', '', '[]', '"text"', 'null']) {
      const response = await asClient(raw);

      expect(response.status, raw).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
    expect(transaction).not.toHaveBeenCalled();
  });

  it('is checked after the login: an invalid body without a token is a 401', async () => {
    expect((await post(undefined, {})).status).toBe(401);
  });

  it('refuses a service that is not one of the provider services', async () => {
    const response = await asClient({ ...body, serviceId: 'service-2' });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: { serviceId: 'Must be a service of this provider' },
      },
    });
    expect(bookingCreate).not.toHaveBeenCalled();
  });

  it('refuses a service that does not exist', async () => {
    const response = await asClient({ ...body, serviceId: 'nope' });

    expect(response.status).toBe(400);
    expect(bookingCreate).not.toHaveBeenCalled();
  });
});

describe('POST /api/bookings: 404 NOT_FOUND', () => {
  it.each([
    ['does not exist', 'provider-unknown'],
    ['is PENDING (not validated yet)', 'provider-pending'],
    ['is SUSPENDED', 'provider-suspended'],
  ])('when the provider %s', async (_label, providerId) => {
    const { serviceId: _service, ...withoutService } = body;
    void _service;

    const response = await asClient({ ...withoutService, providerId });

    expect(response.status).toBe(404);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'NOT_FOUND', message: 'Provider not found.' },
    });
    expect(bookingCreate).not.toHaveBeenCalled();
  });

  it('only looks for an APPROVED provider, and locks its row (SQL)', async () => {
    await asClient(body);

    expect(db.calls[0]).toContain('FROM provider_profiles');
    expect(db.calls[0]).toContain("status = 'APPROVED'");
    expect(db.calls[0]).toContain('FOR UPDATE');
  });
});

describe('POST /api/bookings: 409 SLOT_TAKEN', () => {
  const existing = (status: string, over: Row = {}) =>
    db.bookings.push({
      id: 'booking-old',
      providerId: 'provider-1',
      scheduledAt: new Date(SLOT),
      status,
      ...over,
    });

  it.each(BLOCKING_STATUSES)(
    'when the provider already has a %s booking at that time',
    async (status) => {
      existing(status);

      const response = await asClient(body);

      expect(response.status).toBe(409);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(await response.json()).toEqual({
        error: { code: 'SLOT_TAKEN', message: 'The provider is already booked at that time.' },
      });
      expect(bookingCreate).not.toHaveBeenCalled();
    },
  );

  it('lists exactly PENDING, ACCEPTED and IN_PROGRESS as blocking', () => {
    expect([...BLOCKING_STATUSES]).toEqual(['PENDING', 'ACCEPTED', 'IN_PROGRESS']);
  });

  it.each(['DECLINED', 'CANCELLED', 'COMPLETED'])(
    'is free again after a %s booking',
    async (status) => {
      existing(status);

      expect((await asClient(body)).status).toBe(201);
    },
  );

  it('is free at another time, and for another provider', async () => {
    existing('PENDING', { scheduledAt: new Date('2026-12-08T10:00:00.000Z') });
    existing('PENDING', { providerId: 'provider-2' });

    expect((await asClient(body)).status).toBe(201);
  });

  it('blocks the same slot for any client, including the same one', async () => {
    expect((await asClient(body)).status).toBe(201);
    expect((await post(await clientToken('client-2'), body)).status).toBe(409);
    expect((await asClient(body)).status).toBe(409);
    expect(db.bookings).toHaveLength(1);
  });
});

describe('POST /api/bookings: the transaction', () => {
  it('locks the provider before anything else, then checks the service and the slot, then creates', async () => {
    await asClient(body);

    expect(db.calls.map((call) => call.split(':')[0])).toEqual([
      'lock',
      'service',
      'slot',
      'create',
      'notify',
    ]);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('does not hide a database error', async () => {
    bookingCreate.mockRejectedValue(new Error('database is down'));

    await expect(asClient(body)).rejects.toThrow('database is down');
  });
});

describe('POST /api/bookings: the notification of the provider', () => {
  it('tells the provider of a new request, in the same transaction', async () => {
    const response = await asClient(body);

    expect(response.status).toBe(201);
    const { booking } = await response.json();
    expect(db.notifications).toEqual([
      {
        userId: 'provider-user-1',
        type: 'BOOKING_REQUESTED',
        title: 'Nouvelle demande',
        body: 'Leila K. vous a envoyé une demande de réservation.',
        data: { bookingId: booking.id },
      },
    ]);
    expect(transaction).toHaveBeenCalledTimes(1);
  });

  it('does not tell the client, and does not put the ids of the users in the answer', async () => {
    const text = JSON.stringify(await (await asClient(body)).json());
    expect(db.notifications.map((item) => item.userId)).toEqual(['provider-user-1']);
    expect(text).not.toContain('provider-user-1');
  });

  it.each([
    ['a provider that does not exist', { ...body, providerId: 'nobody' }],
    ['a provider that is not approved', { ...body, providerId: 'provider-pending' }],
    ['a service of another provider', { ...body, serviceId: 'service-2' }],
    ['a date in the past', { ...body, scheduledAt: '2026-12-01T09:30:00.000Z' }],
  ])('creates no notification for %s', async (_name, payload) => {
    await asClient(payload);
    expect(db.notifications).toEqual([]);
  });

  it('creates no notification when the slot is taken', async () => {
    expect((await asClient(body)).status).toBe(201);
    db.notifications = [];

    expect((await asClient(body)).status).toBe(409);

    expect(db.notifications).toEqual([]);
  });

  it('does not hide an error of the notification', async () => {
    notificationCreate.mockRejectedValueOnce(new Error('notifications are down'));
    await expect(asClient(body)).rejects.toThrow('notifications are down');
  });
});
