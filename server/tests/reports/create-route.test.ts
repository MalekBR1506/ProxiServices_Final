import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/reports/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake that runs the queries of the route over in-memory lists,
// so the real filter (the booking AND its client) and open-report check are really exercised.
const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  bookings: [] as {
    id: string;
    clientId: string;
    providerUserId: string;
    status: string;
    acceptedAt: Date | null;
  }[],
  reports: [] as Record<string, unknown>[],
  notifications: [] as Record<string, unknown>[],
}));

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  booking: {
    findFirst: vi.fn(
      async ({
        where,
      }: {
        where: { id: string; clientId?: string; provider?: { userId: string } };
      }) => {
        const found = db.bookings.find(
          (booking) =>
            booking.id === where.id &&
            (where.clientId !== undefined
              ? booking.clientId === where.clientId
              : booking.providerUserId === where.provider?.userId),
        );
        return found
          ? {
              id: found.id,
              status: found.status,
              acceptedAt: found.acceptedAt,
              clientId: found.clientId,
              provider: { userId: found.providerUserId },
            }
          : null;
      },
    ),
  },
  notification: {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      db.notifications.push(data);
      return data;
    }),
  },
  report: {
    findFirst: vi.fn(
      async ({
        where,
      }: {
        where: { reporterId: string; bookingId: string; status: { in: string[] } };
      }) =>
        db.reports.find(
          (report) =>
            report.reporterId === where.reporterId &&
            report.bookingId === where.bookingId &&
            where.status.in.includes(report.status as string),
        ) ?? null,
    ),
    create: vi.fn(
      async ({
        data,
        select,
      }: {
        data: Record<string, unknown>;
        select: Record<string, boolean>;
      }) => {
        const row = {
          id: `report-${db.reports.length + 1}`,
          status: 'OPEN',
          createdAt: new Date('2026-12-17T10:00:00Z'),
          ...data,
        };
        db.reports.push(row);
        // Like Prisma: only the fields of `select` come back.
        return Object.fromEntries(Object.entries(row).filter(([key]) => select[key]));
      },
    ),
  },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    ...prismaMock,
    $transaction: (run: (tx: unknown) => unknown) =>
      run({ ...prismaMock, $queryRaw: async () => [] }),
  },
}));

const SECRET = 'test-secret-for-report-create-tests-0123456789abcdef';

const person = (id: string, role: string) => ({
  id,
  name: `User ${id}`,
  email: `${id}@proxiservice.tn`,
  phone: '+21622123456',
  role,
  providerProfile: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
});

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    person('client-1', 'CLIENT'),
    person('client-2', 'CLIENT'),
    person('provider-1', 'PROVIDER'),
    person('provider-2', 'PROVIDER'),
    person('admin-1', 'ADMIN'),
  ];
  db.bookings = [
    {
      id: 'booking-1',
      clientId: 'client-1',
      providerUserId: 'provider-1',
      status: 'COMPLETED',
      acceptedAt: new Date('2026-12-02T10:00:00Z'),
    },
    {
      id: 'booking-2',
      clientId: 'client-2',
      providerUserId: 'provider-2',
      status: 'COMPLETED',
      acceptedAt: new Date('2026-12-02T10:00:00Z'),
    },
  ];
  db.reports = [];
  db.notifications = [];
  prismaMock.booking.findFirst.mockClear();
  prismaMock.report.create.mockClear();
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    return row
      ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null]))
      : null;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const VALID = {
  bookingId: 'booking-1',
  reason: 'NO_SHOW',
  description: 'The provider never came.',
};

async function post(body: unknown, userId?: string, role = 'CLIENT') {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (userId)
    headers.Authorization = `Bearer ${await signToken({ userId, role: role as 'CLIENT' })}`;
  return POST(
    new Request('http://localhost/api/reports', {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

describe('POST /api/reports: who can call it', () => {
  it('answers 401 without a token, and writes nothing', async () => {
    const response = await post(VALID);

    expect(response.status).toBe(401);
    expect(prismaMock.report.create).not.toHaveBeenCalled();
  });

  it('lets the provider of the booking report it, with their own open report', async () => {
    expect((await post(VALID, 'client-1')).status).toBe(201);
    expect((await post(VALID, 'provider-1', 'PROVIDER')).status).toBe(201);
    expect(db.reports.map((report) => report.reporterId)).toEqual(['client-1', 'provider-1']);
  });

  it('answers 404 to another provider, and writes nothing', async () => {
    expect((await post(VALID, 'provider-2', 'PROVIDER')).status).toBe(404);
    expect(prismaMock.report.create).not.toHaveBeenCalled();
  });

  it('answers 403 to an admin', async () => {
    expect((await post(VALID, 'admin-1', 'ADMIN')).status).toBe(403);
    expect(prismaMock.report.create).not.toHaveBeenCalled();
  });
});

describe('POST /api/reports: the reported person is told', () => {
  it('tells the provider when the client reports, with the 48 hours deadline', async () => {
    await post(VALID, 'client-1');

    expect(db.notifications).toHaveLength(1);
    expect(db.notifications[0]).toMatchObject({
      userId: 'provider-1',
      type: 'REPORT_RECEIVED',
      data: {
        reportId: 'report-1',
        bookingId: 'booking-1',
        deadline: '2026-12-19T10:00:00.000Z',
      },
    });
  });

  it('tells the client when the provider reports, never the author', async () => {
    await post(VALID, 'provider-1', 'PROVIDER');

    expect(db.notifications.map((notification) => notification.userId)).toEqual(['client-1']);
  });

  it('tells nobody when the report is refused', async () => {
    await post(VALID, 'provider-2', 'PROVIDER');

    expect(db.notifications).toHaveLength(0);
  });
});

describe('POST /api/reports: creating a report', () => {
  it('answers 201 with the report, status OPEN, and no author or admin field', async () => {
    const response = await post(VALID, 'client-1');
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(body)).toEqual(['report']);
    expect(body.report).toEqual({
      id: 'report-1',
      bookingId: 'booking-1',
      reason: 'NO_SHOW',
      description: 'The provider never came.',
      status: 'OPEN',
      createdAt: '2026-12-17T10:00:00.000Z',
    });
    expect(db.reports).toHaveLength(1);
  });

  it('takes the author from the token, never from the body, and ignores a status in the body', async () => {
    await post({ ...VALID, reporterId: 'client-2', status: 'RESOLVED' }, 'client-1');

    expect(db.reports[0]).toMatchObject({ reporterId: 'client-1' });
    expect(prismaMock.report.create.mock.calls[0][0].data).not.toHaveProperty('status');
  });

  it('writes the description after trimming it', async () => {
    await post({ ...VALID, description: '   The provider never came.   ' }, 'client-1');

    expect(db.reports[0].description).toBe('The provider never came.');
  });

  it('answers 404 for the booking of another client, the same as for one that does not exist', async () => {
    const foreign = await post({ ...VALID, bookingId: 'booking-2' }, 'client-1');
    const unknown = await post({ ...VALID, bookingId: 'nope' }, 'client-1');

    expect(foreign.status).toBe(404);
    expect(unknown.status).toBe(404);
    expect(await foreign.json()).toEqual(await unknown.json());
    expect(db.reports).toHaveLength(0);
  });

  it('answers 409 REPORT_ALREADY_EXISTS the second time, and keeps only the first report', async () => {
    await post(VALID, 'client-1');
    const again = await post({ ...VALID, description: 'A second message about it.' }, 'client-1');

    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('REPORT_ALREADY_EXISTS');
    expect(db.reports).toHaveLength(1);
  });

  it.each(['IN_REVIEW'])('still refuses a second report while the first is %s', async (status) => {
    await post(VALID, 'client-1');
    db.reports[0].status = status;

    expect((await post(VALID, 'client-1')).status).toBe(409);
  });

  it.each(['RESOLVED', 'REJECTED'])(
    'lets the client report again once it is %s',
    async (status) => {
      await post(VALID, 'client-1');
      db.reports[0].status = status;

      expect((await post(VALID, 'client-1')).status).toBe(201);
      expect(db.reports).toHaveLength(2);
    },
  );

  it('lets two different clients report their own bookings', async () => {
    expect((await post(VALID, 'client-1')).status).toBe(201);
    expect((await post({ ...VALID, bookingId: 'booking-2' }, 'client-2')).status).toBe(201);
  });
});

describe('POST /api/reports: which bookings can be reported', () => {
  const accepted = new Date('2026-12-02T10:00:00Z');

  it.each([
    ['ACCEPTED', accepted],
    ['IN_PROGRESS', accepted],
    ['COMPLETED', accepted],
    ['CANCELLED', accepted],
  ])('accepts a %s booking that had been accepted', async (status, acceptedAt) => {
    Object.assign(db.bookings[0], { status, acceptedAt });

    expect((await post(VALID, 'client-1')).status).toBe(201);
  });

  it.each(['PENDING', 'DECLINED', 'CANCELLED'])(
    'answers 409 BOOKING_NOT_REPORTABLE for a %s booking that was never accepted',
    async (status) => {
      Object.assign(db.bookings[0], { status, acceptedAt: null });

      const response = await post(VALID, 'client-1');

      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('BOOKING_NOT_REPORTABLE');
      expect(db.reports).toHaveLength(0);
    },
  );
});

describe('POST /api/reports: bad input', () => {
  it('answers 400 VALIDATION_ERROR with the fields, and does not look at the database', async () => {
    const response = await post(
      { bookingId: '', reason: 'LATE', description: 'short' },
      'client-1',
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(Object.keys(body.error.fields).sort()).toEqual(['bookingId', 'description', 'reason']);
    expect(prismaMock.booking.findFirst).not.toHaveBeenCalled();
  });

  it('answers 400 for a body that is not a JSON object', async () => {
    for (const body of ['not json', '[]', 'null', '"text"']) {
      expect((await post(body, 'client-1')).status, body).toBe(400);
    }
    expect(prismaMock.report.create).not.toHaveBeenCalled();
  });
});
