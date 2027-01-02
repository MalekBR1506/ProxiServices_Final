import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH } from '@/app/api/bookings/[id]/status/route';
import { POST } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';
import { PAUSED_UNTIL_BACK } from '@/lib/providers/pause';

// A provider "En pause" gets no new request (409 PROVIDER_PAUSED), but the bookings already accepted
// go on: the provider can still start and complete them. No database: the transaction gets a small
// fake client, as in tests/bookings/.
type Row = Record<string, unknown>;
const { userFindUnique, queryRaw, bookingFindFirst, bookingCreate, bookingUpdateMany, db } =
  vi.hoisted(() => ({
    userFindUnique: vi.fn(),
    queryRaw: vi.fn(),
    bookingFindFirst: vi.fn(),
    bookingCreate: vi.fn(),
    bookingUpdateMany: vi.fn(),
    db: {
      users: [] as Row[],
      provider: { id: 'profile-1', status: 'APPROVED', pausedUntil: null as Date | null },
      booking: {} as Row,
    },
  }));
// The expiry of old requests (I21) is covered by its own tests: here it does nothing.
vi.mock('@/lib/booking/expire', () => ({ expireRequests: vi.fn() }));
vi.mock('@/lib/prisma', () => {
  const tx = {
    $queryRaw: queryRaw,
    service: { findFirst: vi.fn(async () => null) },
    booking: {
      findFirst: bookingFindFirst,
      create: bookingCreate,
      updateMany: bookingUpdateMany,
      findUniqueOrThrow: vi.fn(async () => db.booking),
    },
    notification: { create: vi.fn(async ({ data }: { data: unknown }) => data) },
    // The notification settings of the person told (I26): everything on.
    user: {
      findUnique: vi.fn(async () => ({ notifyMessages: true, notifyBookingUpdates: true })),
    },
  };
  return {
    prisma: {
      user: { findUnique: userFindUnique },
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const SECRET = 'test-secret-for-provider-pause-bookings-0123456789abcdef';
const NOW = new Date('2026-12-07T10:00:00.000Z');

function bookingRow(status: string): Row {
  return {
    id: 'booking-1',
    status,
    clientId: 'client-1',
    scheduledAt: new Date('2026-12-07T09:30:00.000Z'),
    address: 'Rue de la République, Ben Arous',
    description: 'Fuite chauffe-eau. Vanne déjà fermée.',
    createdAt: new Date('2026-12-01T08:00:00.000Z'),
    updatedAt: new Date('2026-12-02T08:00:00.000Z'),
    acceptedAt: new Date('2026-12-02T08:00:00.000Z'),
    startedAt: status === 'IN_PROGRESS' ? new Date('2026-12-07T09:30:00.000Z') : null,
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
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
  ];
  db.provider = { id: 'profile-1', status: 'APPROVED', pausedUntil: null };
  db.booking = bookingRow('ACCEPTED');

  userFindUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((user) => user.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
  // The lock of the provider (POST) gives the pause column with the row; the locking read of the
  // status (PATCH, only when the booking changed meanwhile) is not used here.
  queryRaw
    .mockReset()
    .mockImplementation(async (_strings: unknown, id: string) =>
      id === db.provider.id && db.provider.status === 'APPROVED'
        ? [{ id: db.provider.id, pausedUntil: db.provider.pausedUntil }]
        : [],
    );
  bookingFindFirst.mockReset().mockImplementation(async ({ where }) => {
    // The slot check of POST has `providerId`; the read of PATCH has the id of the booking.
    if (where.providerId !== undefined) return null;
    return { status: db.booking.status, scheduledAt: db.booking.scheduledAt };
  });
  bookingCreate.mockReset().mockImplementation(async ({ data }) => ({
    ...bookingRow('PENDING'),
    ...data,
    acceptedAt: null,
  }));
  bookingUpdateMany.mockReset().mockImplementation(async ({ where, data }) => {
    if (where.status !== db.booking.status) return { count: 0 };
    Object.assign(db.booking, data);
    return { count: 1 };
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function book() {
  const auth = await signToken({ userId: 'client-1', role: 'CLIENT' });
  const response = await POST(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` },
      body: JSON.stringify({
        providerId: 'profile-1',
        scheduledAt: '2026-12-08T09:30:00.000Z',
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

async function moveTo(status: string) {
  const auth = await signToken({ userId: 'provider-user-1', role: 'PROVIDER' });
  const response = await PATCH(
    new Request('http://localhost/api/bookings/booking-1/status', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth}` },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id: 'booking-1' }) },
  );
  return { status: response.status, body: await response.json() };
}

describe('POST /api/bookings to a paused provider', () => {
  it('answers 409 PROVIDER_PAUSED and creates nothing', async () => {
    db.provider.pausedUntil = new Date('2026-12-10T00:00:00.000Z');

    expect(await book()).toEqual({
      status: 409,
      body: {
        error: {
          code: 'PROVIDER_PAUSED',
          message: 'The provider is not taking new requests for now.',
        },
      },
    });
    expect(bookingCreate).not.toHaveBeenCalled();
  });

  it('answers 409 PROVIDER_PAUSED for "until I come back" too', async () => {
    db.provider.pausedUntil = PAUSED_UNTIL_BACK;

    expect((await book()).body.error.code).toBe('PROVIDER_PAUSED');
  });

  it('books again once the end date has passed', async () => {
    db.provider.pausedUntil = new Date('2026-12-07T09:00:00.000Z');

    const answer = await book();

    expect(answer.status).toBe(201);
    expect(answer.body.booking.status).toBe('PENDING');
    expect(bookingCreate).toHaveBeenCalledTimes(1);
  });
});

describe('the bookings already accepted go on during a pause', () => {
  beforeEach(() => {
    db.provider.pausedUntil = PAUSED_UNTIL_BACK;
  });

  it('the provider can still start an accepted job', async () => {
    const answer = await moveTo('IN_PROGRESS');

    expect(answer.status).toBe(200);
    expect(db.booking.status).toBe('IN_PROGRESS');
  });

  it('the provider can still finish a job under way', async () => {
    db.booking = bookingRow('IN_PROGRESS');

    const answer = await moveTo('COMPLETED');

    expect(answer.status).toBe(200);
    expect(db.booking.status).toBe('COMPLETED');
    expect(db.booking.completedAt).toEqual(NOW);
  });
});
