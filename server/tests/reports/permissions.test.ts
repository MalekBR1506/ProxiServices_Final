import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH } from '@/app/api/admin/reports/[id]/route';
import { GET as adminGET } from '@/app/api/admin/reports/route';
import { GET as mineGET } from '@/app/api/reports/mine/route';
import { POST } from '@/app/api/reports/route';
import { signToken } from '@/lib/auth/session';

// Who can do what with a report, on every report route. No database: Prisma is replaced by a fake
// over in-memory lists that applies the real filters (ownership, author, open report).

type Booking = { id: string; clientId: string; providerUserId: string };
type Report = { id: string; reporterId: string; bookingId: string; status: string };

const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  bookings: [] as unknown[],
  reports: [] as unknown[],
  // Everything that a route wrote: it stays empty when a caller is refused.
  writes: [] as string[],
}));
const bookings = () => db.bookings as Booking[];
const reports = () => db.reports as Report[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  booking: {
    findFirst: vi.fn(
      async ({
        where,
      }: {
        where: { id: string; clientId?: string; provider?: { userId: string } };
      }) => {
        const found = bookings().find(
          (booking) =>
            booking.id === where.id &&
            (where.clientId !== undefined
              ? booking.clientId === where.clientId
              : booking.providerUserId === where.provider?.userId),
        );
        return found
          ? {
              id: found.id,
              status: 'COMPLETED',
              acceptedAt: new Date(),
              clientId: found.clientId,
              provider: { userId: found.providerUserId },
            }
          : null;
      },
    ),
  },
  report: {
    findFirst: vi.fn(
      async ({
        where,
      }: {
        where: { reporterId: string; bookingId: string; status: { in: string[] } };
      }) =>
        reports().find(
          (report) =>
            report.reporterId === where.reporterId &&
            report.bookingId === where.bookingId &&
            where.status.in.includes(report.status),
        ) ?? null,
    ),
    create: vi.fn(async ({ data }: { data: Omit<Report, 'id' | 'status'> }) => {
      const row = { id: `report-${reports().length + 1}`, status: 'OPEN', ...data };
      db.reports.push(row);
      db.writes.push('report.create');
      return {
        id: row.id,
        bookingId: row.bookingId,
        status: row.status,
        createdAt: new Date('2026-12-17T10:00:00Z'),
      };
    }),
    findMany: vi.fn(async ({ where }: { where: { reporterId?: string } }) =>
      reports().filter((r) => where.reporterId === undefined || r.reporterId === where.reporterId),
    ),
    count: vi.fn(
      async ({ where }: { where: { reporterId?: string } }) =>
        reports().filter((r) => where.reporterId === undefined || r.reporterId === where.reporterId)
          .length,
    ),
    groupBy: vi.fn(async () => []),
    findUnique: vi.fn(async () => null),
    updateMany: vi.fn(async () => {
      db.writes.push('report.updateMany');
      return { count: 1 };
    }),
  },
  adminAction: { create: vi.fn(async () => db.writes.push('adminAction.create')) },
  notification: { create: vi.fn(async () => db.writes.push('notification.create')) },
  $queryRaw: vi.fn(async () => []),
  // The routes use both forms: a callback and a list of queries.
  $transaction: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-report-permission-tests-0123456789abcdef';

type Who = 'client-1' | 'client-2' | 'provider-1' | 'provider-2' | 'admin-1';

const roleOf = (who: Who) =>
  who.startsWith('client') ? 'CLIENT' : who.startsWith('provider') ? 'PROVIDER' : 'ADMIN';

async function request(path: string, who: Who | null, method = 'GET', body?: unknown) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (who) {
    headers.Authorization = `Bearer ${await signToken({ userId: who, role: roleOf(who) })}`;
  }
  return new Request(`http://localhost${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const report = async (who: Who | null, bookingId = 'booking-1') =>
  POST(
    await request('/api/reports', who, 'POST', {
      bookingId,
      reason: 'OTHER',
      description: 'Something went wrong here.',
    }),
  );
const mine = async (who: Who | null) => mineGET(await request('/api/reports/mine', who));
const adminList = async (who: Who | null) => adminGET(await request('/api/admin/reports', who));
const adminChange = async (who: Who | null) =>
  PATCH(await request('/api/admin/reports/report-1', who, 'PATCH', { status: 'RESOLVED' }), {
    params: Promise.resolve({ id: 'report-1' }),
  });

const code = async (response: Response) => (await response.json()).error.code;

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = (['client-1', 'client-2', 'provider-1', 'provider-2', 'admin-1'] as const).map(
    (id) => ({ id, name: id, role: roleOf(id), providerProfile: null }),
  );
  // booking-1 is between client-1 and provider-1, booking-2 between client-2 and provider-2.
  db.bookings = [
    { id: 'booking-1', clientId: 'client-1', providerUserId: 'provider-1' },
    { id: 'booking-2', clientId: 'client-2', providerUserId: 'provider-2' },
  ];
  db.reports = [];
  db.writes = [];
  prismaMock.user.findUnique.mockImplementation(async ({ where }) => {
    return db.users.find((user) => user.id === where.id) ?? null;
  });
  prismaMock.$transaction.mockImplementation(async (work) =>
    Array.isArray(work) ? Promise.all(work) : work(prismaMock),
  );
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('without a token', () => {
  it.each([
    ['POST /api/reports', report],
    ['GET /api/reports/mine', mine],
    ['GET /api/admin/reports', adminList],
    ['PATCH /api/admin/reports/[id]', adminChange],
  ])('%s answers 401 and writes nothing', async (_route, call) => {
    expect((await call(null)).status).toBe(401);
    expect(db.writes).toEqual([]);
  });
});

describe('reporting a booking', () => {
  it.each(['client-1', 'provider-1'] as const)('is allowed to %s, a participant', async (who) => {
    expect((await report(who)).status).toBe(201);
    expect(reports()).toMatchObject([{ reporterId: who, bookingId: 'booking-1' }]);
  });

  it.each(['client-2', 'provider-2'] as const)(
    'answers 404 to %s, who is not part of it, and writes nothing',
    async (who) => {
      const response = await report(who);

      expect(response.status).toBe(404);
      expect(await code(response)).toBe('NOT_FOUND');
      expect(db.writes).toEqual([]);
    },
  );

  it('answers 403 to an admin and writes nothing', async () => {
    expect((await report('admin-1')).status).toBe(403);
    expect(db.writes).toEqual([]);
  });

  it.each(['client-1', 'provider-1'] as const)(
    'answers 409 to a second open report of %s',
    async (who) => {
      await report(who);
      const again = await report(who);

      expect(again.status).toBe(409);
      expect(await code(again)).toBe('REPORT_ALREADY_EXISTS');
      expect(reports()).toHaveLength(1);
    },
  );

  it('counts each person apart: the client and the provider can both report it', async () => {
    expect((await report('client-1')).status).toBe(201);
    expect((await report('provider-1')).status).toBe(201);
  });
});

describe('GET /api/reports/mine', () => {
  it('shows each person only their own report', async () => {
    await report('client-1');
    await report('provider-1');

    for (const [who, id] of [
      ['client-1', 'report-1'],
      ['provider-1', 'report-2'],
    ] as const) {
      const body = await (await mine(who)).json();
      expect(body.total).toBe(1);
      expect(body.items).toMatchObject([{ id }]);
    }
    expect((await (await mine('client-2')).json()).items).toEqual([]);
  });

  it('answers 403 to an admin', async () => {
    expect((await mine('admin-1')).status).toBe(403);
  });
});

describe('the admin routes', () => {
  it.each(['client-1', 'provider-1'] as const)(
    'answer 403 to %s, even a participant, and change nothing',
    async (who) => {
      await report('client-1');
      db.writes = [];

      for (const response of [await adminList(who), await adminChange(who)]) {
        expect(response.status).toBe(403);
        expect(await code(response)).toBe('FORBIDDEN');
      }
      expect(db.writes).toEqual([]);
    },
  );

  it('let an admin list the reports', async () => {
    expect((await adminList('admin-1')).status).toBe(200);
  });
});
