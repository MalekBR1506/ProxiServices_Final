import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/bookings/route';
import { PATCH } from '@/app/api/bookings/[id]/status/route';
import { BLOCKING_STATUSES } from '@/lib/booking/create';
import { signToken } from '@/lib/auth/session';

// A client cancels a booking (docs/bookings.md: PENDING to CANCELLED and ACCEPTED to CANCELLED, by
// the booking's client only). This file follows the whole flow as the client lives it: the cancel,
// the refusals, and what the client and the provider see afterwards.
//
// No database: Prisma is replaced by a small fake with an in-memory table of bookings. It really
// applies the `where` it receives (id, owner, status), so the tests check what the routes ask for.
type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';
type UserRow = Record<string, unknown>;
type Row = {
  id: string;
  status: string;
  clientId: string;
  acceptedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  provider: { id: string; userId: string; [key: string]: unknown };
  [key: string]: unknown;
};
type Where = { id?: string; status?: string; clientId?: string; provider?: { userId?: string } };

const {
  findUnique,
  findFirst,
  findMany,
  count,
  updateMany,
  findUniqueOrThrow,
  notificationCreate,
  db,
} = vi.hoisted(() => ({
  findUnique: vi.fn(),
  findFirst: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  updateMany: vi.fn(),
  findUniqueOrThrow: vi.fn(),
  notificationCreate: vi.fn(),
  db: { users: [] as UserRow[], bookings: [] as Row[], notifications: [] as unknown[] },
}));
vi.mock('@/lib/prisma', () => {
  const tx = {
    booking: { findFirst, updateMany, findUniqueOrThrow },
    notification: { create: notificationCreate },
  };
  return {
    prisma: {
      user: { findUnique },
      booking: { findMany, count },
      // The status route passes a function, the list route passes an array of queries.
      $transaction: (work: unknown) =>
        Array.isArray(work) ? Promise.all(work) : (work as (client: typeof tx) => unknown)(tx),
    },
  };
});

const SECRET = 'test-secret-for-booking-cancel-tests-0123456789abcdef';
const ACCEPTED_AT = new Date('2026-12-02T08:00:00.000Z');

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
    acceptedAt: status === 'PENDING' ? null : ACCEPTED_AT,
    startedAt: null,
    completedAt: null,
    finalPriceMillimes: null,
    finalPriceReason: null,
    estimatedPriceMinMillimes: null,
    estimatedPriceMaxMillimes: null,
    estimateStatus: null,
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
    ...over,
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', name: 'Leila Karoui', phone: '+21620000001', role: 'CLIENT' },
    { id: 'client-2', name: 'Amine Gharbi', phone: '+21620000003', role: 'CLIENT' },
    { id: 'provider-user-1', name: 'Sami Trabelsi', phone: '+21620000002', role: 'PROVIDER' },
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
    return row ? { status: row.status } : null;
  });
  updateMany.mockReset().mockImplementation(async ({ where, data }) => {
    const row = db.bookings.find((candidate) => matches(candidate, where));
    if (!row) return { count: 0 };
    Object.assign(row, data);
    return { count: 1 };
  });
  findUniqueOrThrow.mockReset().mockImplementation(async ({ where }) => {
    const row = db.bookings.find((candidate) => candidate.id === where.id);
    if (!row) throw new Error('not found');
    return row;
  });
  findMany.mockReset().mockImplementation(async ({ where }) => {
    return db.bookings.filter((row) => matches(row, where));
  });
  count.mockReset().mockImplementation(async ({ where }) => {
    return db.bookings.filter((row) => matches(row, where)).length;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

async function cancel(userId: string, role: Role, id = 'booking-1'): Promise<Response> {
  const token = await signToken({ userId, role });
  return PATCH(
    new Request(`http://localhost/api/bookings/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'CANCELLED' }),
    }),
    { params: Promise.resolve({ id }) },
  );
}
const cancelAsClient = () => cancel('client-1', 'CLIENT');

async function list(userId: string, role: Role, query = ''): Promise<Response> {
  const token = await signToken({ userId, role });
  return GET(
    new Request(`http://localhost/api/bookings${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  );
}

describe('a client cancels their booking', () => {
  it('cancels a PENDING booking: 200, CANCELLED, and no date is written', async () => {
    const response = await cancelAsClient();

    expect(response.status).toBe(200);
    const { booking: body } = await response.json();
    expect(body).toMatchObject({
      id: 'booking-1',
      status: 'CANCELLED',
      acceptedAt: null,
      startedAt: null,
      completedAt: null,
      finalPriceMillimes: null,
      cancelReason: null,
    });
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'booking-1', status: 'PENDING' },
      data: { status: 'CANCELLED' },
    });
  });

  it('cancels an ACCEPTED booking: 200, CANCELLED, and the acceptance date stays', async () => {
    db.bookings = [booking('ACCEPTED')];

    const response = await cancelAsClient();

    expect(response.status).toBe(200);
    const { booking: body } = await response.json();
    expect(body.status).toBe('CANCELLED');
    expect(body.acceptedAt).toBe(ACCEPTED_AT.toISOString());
    expect(updateMany.mock.calls[0][0]).toEqual({
      where: { id: 'booking-1', status: 'ACCEPTED' },
      data: { status: 'CANCELLED' },
    });
  });

  it('keeps the answer private: no-store, and the contract shape', async () => {
    const response = await cancelAsClient();

    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(Object.keys((await response.json()).booking).sort()).toEqual([
      'acceptedAt',
      'address',
      'cancelReason',
      'client',
      'completedAt',
      'createdAt',
      'description',
      'estimate',
      'finalPriceMillimes',
      'finalPriceReason',
      'id',
      'provider',
      'review',
      'scheduledAt',
      'service',
      'startedAt',
      'status',
      'updatedAt',
    ]);
  });
});

describe('a client can not cancel once the booking is past ACCEPTED, or over', () => {
  it.each(['IN_PROGRESS', 'COMPLETED', 'DECLINED', 'CANCELLED'])(
    'refuses a %s booking: 409 INVALID_TRANSITION, and the status does not change',
    async (status) => {
      db.bookings = [booking(status)];

      const response = await cancelAsClient();

      expect(response.status).toBe(409);
      expect((await response.json()).error).toMatchObject({
        code: 'INVALID_TRANSITION',
        from: status,
        to: 'CANCELLED',
      });
      expect(db.bookings[0].status).toBe(status);
      expect(updateMany).not.toHaveBeenCalled();
    },
  );

  it('refuses a second cancel of the same booking', async () => {
    expect((await cancelAsClient()).status).toBe(200);

    const again = await cancelAsClient();

    expect(again.status).toBe(409);
    expect(db.bookings[0].status).toBe('CANCELLED');
  });
});

describe('only the client of the booking can cancel it', () => {
  it('answers 404 to another client, and the booking stays active', async () => {
    const response = await cancel('client-2', 'CLIENT');

    expect(response.status).toBe(404);
    expect(db.bookings[0].status).toBe('PENDING');
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('answers 403 to the provider of the booking: a provider declines, never cancels', async () => {
    for (const status of ['PENDING', 'ACCEPTED']) {
      db.bookings = [booking(status)];

      const response = await cancel('provider-user-1', 'PROVIDER');

      expect(response.status).toBe(403);
      expect(db.bookings[0].status).toBe(status);
    }
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('answers 403 to an admin', async () => {
    const response = await cancel('admin-1', 'ADMIN');

    expect(response.status).toBe(403);
    expect(db.bookings[0].status).toBe('PENDING');
  });
});

describe('after the cancel', () => {
  it('shows CANCELLED to the client and to the provider, and in the CANCELLED filter', async () => {
    await cancelAsClient();

    for (const [userId, role] of [
      ['client-1', 'CLIENT'],
      ['provider-user-1', 'PROVIDER'],
    ] as const) {
      const body = await (await list(userId, role)).json();
      expect(body.items.map((item: { status: string }) => item.status)).toEqual(['CANCELLED']);

      const filtered = await (await list(userId, role, '?status=CANCELLED')).json();
      expect(filtered.total).toBe(1);

      const active = await (await list(userId, role, '?status=PENDING')).json();
      expect(active.total).toBe(0);
    }
  });

  it('frees the time slot: a cancelled booking does not block the provider', () => {
    expect(BLOCKING_STATUSES).not.toContain('CANCELLED');
  });
});
