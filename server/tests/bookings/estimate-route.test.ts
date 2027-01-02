import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH } from '@/app/api/bookings/[id]/estimate/route';
import { signToken } from '@/lib/auth/session';

// PATCH /api/bookings/[id]/estimate without a database: Prisma is replaced by a small fake that
// applies the `where` it receives. What is really written is in tests/integration/bookings/estimate.test.ts.

type Row = Record<string, unknown> & { id: string; clientId: string };

const { findUnique, findFirst, updateMany, findUniqueOrThrow, notificationCreate, db } = vi.hoisted(
  () => ({
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    updateMany: vi.fn(),
    findUniqueOrThrow: vi.fn(),
    notificationCreate: vi.fn(),
    db: { bookings: [] as Row[], notifications: [] as Record<string, unknown>[] },
  }),
);
vi.mock('@/lib/prisma', () => {
  const tx = {
    booking: { findFirst, updateMany, findUniqueOrThrow },
    notification: { create: notificationCreate },
  };
  return {
    prisma: {
      user: { findUnique },
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const SECRET = 'test-only-secret-change-me-0123456789abcdef';
const USERS = [
  { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
  { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
  { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
];

const booking = (over: Partial<Row> = {}): Row => ({
  id: 'booking-1',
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
  finalPriceMillimes: null,
  finalPriceReason: null,
  estimatedPriceMinMillimes: 80_000,
  estimatedPriceMaxMillimes: 100_000,
  estimateStatus: 'PENDING',
  estimateNote: null,
  estimateDecidedAt: null,
  client: { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001' },
  provider: {
    id: 'profile-1',
    userId: 'provider-user-1',
    phone: '+21620000009',
    ratingAvg: 4.9,
    ratingCount: 32,
    user: { name: 'Sami Trabelsi' },
  },
  service: null,
  review: null,
  ...over,
});

const matches = (row: Row, where: Record<string, unknown>) =>
  Object.entries(where).every(([key, value]) => row[key] === value);

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.bookings = [booking()];
  db.notifications = [];
  findUnique.mockReset().mockImplementation(async ({ where }) => {
    const row = USERS.find((user) => user.id === where.id);
    return row ?? null;
  });
  findFirst.mockReset().mockImplementation(async ({ where }) => {
    return db.bookings.find((row) => matches(row, where)) ?? null;
  });
  updateMany.mockReset().mockImplementation(async ({ where, data }) => {
    const row = db.bookings.find((candidate) => matches(candidate, where));
    if (!row) return { count: 0 };
    Object.assign(row, data);
    return { count: 1 };
  });
  findUniqueOrThrow.mockReset().mockImplementation(async ({ where }) => {
    return db.bookings.find((row) => row.id === where.id);
  });
  notificationCreate.mockReset().mockImplementation(async ({ data }) => {
    db.notifications.push(data);
    return data;
  });
});

async function call(userId: string | null, role: string, body: unknown, id = 'booking-1') {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userId)
    headers.Authorization = `Bearer ${await signToken({ userId, role: role as 'CLIENT' })}`;
  return PATCH(
    new Request('http://localhost/api/bookings/x/estimate', {
      method: 'PATCH',
      headers,
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe('PATCH /api/bookings/[id]/estimate', () => {
  it('needs a login, and a client', async () => {
    expect((await call(null, 'CLIENT', { decision: 'CONFIRMED' })).status).toBe(401);
    expect((await call('provider-user-1', 'PROVIDER', { decision: 'CONFIRMED' })).status).toBe(403);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('is 404 for a client who is not the one of the booking', async () => {
    const response = await call('client-2', 'CLIENT', { decision: 'CONFIRMED' });
    expect(response.status).toBe(404);
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('is 400 for a decision that is not CONFIRMED or REFUSED', async () => {
    expect((await call('client-1', 'CLIENT', { decision: 'PENDING' })).status).toBe(400);
    expect((await call('client-1', 'CLIENT', {})).status).toBe(400);
  });

  it('confirms: writes only the estimate fields, only if still ACCEPTED and PENDING, tells nobody', async () => {
    const response = await call('client-1', 'CLIENT', { decision: 'CONFIRMED' });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(updateMany.mock.calls[0]![0].where).toEqual({
      id: 'booking-1',
      clientId: 'client-1',
      status: 'ACCEPTED',
      estimateStatus: 'PENDING',
    });
    const data = updateMany.mock.calls[0]![0].data;
    expect(data.estimateStatus).toBe('CONFIRMED');
    expect(data.status).toBeUndefined();
    expect(db.notifications).toEqual([]);
    expect((await response.json()).booking.estimate.status).toBe('CONFIRMED');
  });

  it('refuses: cancels the booking and tells the provider why', async () => {
    const response = await call('client-1', 'CLIENT', { decision: 'REFUSED' });

    expect(response.status).toBe(200);
    expect(updateMany.mock.calls[0]![0].data.status).toBe('CANCELLED');
    const body = (await response.json()).booking;
    expect(body).toMatchObject({ status: 'CANCELLED', cancelReason: 'ESTIMATE_REFUSED' });
    expect(db.notifications).toEqual([
      expect.objectContaining({
        userId: 'provider-user-1',
        type: 'BOOKING_CANCELLED',
        data: { bookingId: 'booking-1', reason: 'ESTIMATE_REFUSED' },
      }),
    ]);
  });

  it('is 409 when the estimate is not waiting, and changes nothing', async () => {
    db.bookings = [booking({ estimateStatus: 'CONFIRMED' })];
    const response = await call('client-1', 'CLIENT', { decision: 'REFUSED' });
    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('ESTIMATE_NOT_PENDING');
    expect(db.bookings[0]).toMatchObject({ status: 'ACCEPTED', estimateStatus: 'CONFIRMED' });
    expect(db.notifications).toEqual([]);
  });
});
