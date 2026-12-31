import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/admin/reports/route';
import { PATCH } from '@/app/api/admin/reports/[id]/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake that runs the queries of the routes (filter, order, page and
// the conditional update) over in-memory lists. The write of a status and the write of the admin log
// must both go through the client of the transaction, and a failure undoes both, like in MariaDB.
type Report = {
  id: string;
  reason: string;
  description: string;
  status: string;
  adminNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  reporter: { id: string; name: string };
  booking: {
    id: string;
    number: string;
    status: string;
    scheduledAt: Date;
    client: { id: string; name: string };
    provider: { id: string; user: { name: string } };
  };
};

const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  reports: [] as unknown[],
  // The rows of the admin log that were written (and not rolled back).
  log: [] as Record<string, unknown>[],
  // A test sets it to make the insert of the log row fail.
  failLog: false,
  // The notifications that were written (and not rolled back), and the switch that makes one fail.
  notifications: [] as Record<string, unknown>[],
  failNotify: false,
  // A test sets it to simulate another admin who changes the report between the read and the update.
  raceTo: null as string | null,
  // True while a write goes through the client of the transaction.
  viaTransaction: false,
  // The `select` of the last read, to check that nothing private is asked for.
  lastSelect: null as unknown,
}));

const reports = () => db.reports as Report[];
type Where = { id?: string; status?: string; booking?: { number: { contains: string } } };
const matches = (report: Report, where: Where = {}) =>
  (where.id === undefined || report.id === where.id) &&
  (where.status === undefined || report.status === where.status) &&
  (where.booking === undefined ||
    report.booking.number.toLowerCase().includes(where.booking.number.contains.toLowerCase()));

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  report: {
    count: vi.fn(
      async ({ where }: { where: Where }) => reports().filter((r) => matches(r, where)).length,
    ),
    // One row per status that exists, like Prisma.
    groupBy: vi.fn(async () => {
      const counts = new Map<string, number>();
      for (const report of reports())
        counts.set(report.status, (counts.get(report.status) ?? 0) + 1);
      return [...counts].map(([status, count]) => ({ status, _count: { _all: count } }));
    }),
    findMany: vi.fn(
      async ({
        where,
        select,
        skip,
        take,
      }: {
        where: Where;
        select: unknown;
        skip: number;
        take: number;
      }) => {
        db.lastSelect = select;
        return reports()
          .filter((r) => matches(r, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1))
          .slice(skip, skip + take);
      },
    ),
    findUnique: vi.fn(async ({ where, select }: { where: Where; select: unknown }) => {
      db.lastSelect = select;
      const found = reports().find((r) => matches(r, where));
      return found ? structuredClone(found) : null;
    }),
    updateMany: vi.fn(async ({ where, data }: { where: Where; data: Record<string, unknown> }) => {
      if (!db.viaTransaction) throw new Error('the status was changed outside the transaction');
      if (db.raceTo !== null) {
        // Another admin got there first.
        for (const report of reports()) if (report.id === where.id) report.status = db.raceTo;
      }
      const found = reports().filter((r) => matches(r, where));
      for (const report of found) Object.assign(report, data);
      return { count: found.length };
    }),
  },
  adminAction: {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (!db.viaTransaction) throw new Error('the log row was written outside the transaction');
      if (db.failLog) throw new Error('the log insert failed');
      db.log.push({ id: `log-${db.log.length + 1}`, createdAt: new Date(), ...data });
      return { id: `log-${db.log.length}` };
    }),
  },
  notification: {
    create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
      if (!db.viaTransaction)
        throw new Error('the notification was written outside the transaction');
      if (db.failNotify) throw new Error('the notification insert failed');
      db.notifications.push(data);
      return {};
    }),
  },
  // Like a real transaction: what the callback changed is undone when it throws.
  $transaction: vi.fn(async (run: (tx: unknown) => Promise<unknown>) => {
    const statuses = reports().map((report) => report.status);
    const logged = db.log.length;
    const notified = db.notifications.length;
    const through =
      <A, R>(call: (args: A) => Promise<R>) =>
      async (args: A) => {
        db.viaTransaction = true;
        try {
          return await call(args);
        } finally {
          db.viaTransaction = false;
        }
      };
    const tx = {
      report: {
        findUnique: prismaMock.report.findUnique,
        updateMany: through(prismaMock.report.updateMany),
      },
      adminAction: { create: through(prismaMock.adminAction.create) },
      notification: { create: through(prismaMock.notification.create) },
    };
    try {
      return await run(tx);
    } catch (error) {
      reports().forEach((report, index) => (report.status = statuses[index]));
      db.log.length = logged;
      db.notifications.length = notified;
      throw error;
    }
  }),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-admin-reports-tests-0123456789abcdef';
const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-17T12:00:00Z');

const person = (id: string, role: string) => ({
  id,
  name: `User ${id}`,
  email: `${id}@proxiservice.tn`,
  phone: '+21622123456',
  role,
  providerProfile: null,
  createdAt: new Date('2026-12-01T10:00:00Z'),
});

function makeReport(number: number, status = 'OPEN', daysAgo = number): Report {
  return {
    id: `report-${String(number).padStart(3, '0')}`,
    reason: 'NO_SHOW',
    description: `Message ${number} of the client.`,
    status,
    adminNote: null,
    resolvedAt: null,
    createdAt: new Date(NOW - daysAgo * DAY),
    updatedAt: new Date(NOW - daysAgo * DAY),
    reporter: { id: 'client-1', name: 'Leila' },
    booking: {
      id: `booking-${number}`,
      number: `DPN-26-${String(number).padStart(6, '0')}`,
      status: 'ACCEPTED',
      scheduledAt: new Date(NOW + DAY),
      client: { id: 'client-1', name: 'Leila' },
      provider: { id: 'profile-1', user: { name: 'Sami' } },
    },
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [person('admin-1', 'ADMIN'), person('client-1', 'CLIENT')];
  db.reports = [];
  db.log = [];
  db.failLog = false;
  db.notifications = [];
  db.failNotify = false;
  db.raceTo = null;
  db.viaTransaction = false;
  db.lastSelect = null;
  for (const mock of [
    prismaMock.report.count,
    prismaMock.report.groupBy,
    prismaMock.report.findMany,
    prismaMock.report.findUnique,
    prismaMock.report.updateMany,
    prismaMock.adminAction.create,
    prismaMock.$transaction,
  ]) {
    mock.mockClear();
  }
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

const adminToken = () => signToken({ userId: 'admin-1', role: 'ADMIN' });

async function list(query = '') {
  return GET(
    new Request(`http://localhost/api/admin/reports${query}`, {
      headers: { Authorization: `Bearer ${await adminToken()}` },
    }),
  );
}

async function patch(id: string, body: unknown, token?: string) {
  const bearer = token ?? (await adminToken());
  return PATCH(
    new Request(`http://localhost/api/admin/reports/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

describe('GET /api/admin/reports', () => {
  it('lists the reports newest first, with the page, the limit and the total', async () => {
    db.reports = [makeReport(3), makeReport(1), makeReport(2)];

    const response = await list();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([
      'report-001',
      'report-002',
      'report-003',
    ]);
    expect([body.page, body.limit, body.total]).toEqual([1, 20, 3]);
  });

  it('gives the author, the client and the provider as { id, name } and nothing private', async () => {
    db.reports = [makeReport(1)];

    const { items } = await (await list()).json();

    expect(items[0]).toEqual({
      id: 'report-001',
      reason: 'NO_SHOW',
      description: 'Message 1 of the client.',
      status: 'OPEN',
      adminNote: null,
      resolvedAt: null,
      createdAt: new Date(NOW - DAY).toISOString(),
      updatedAt: new Date(NOW - DAY).toISOString(),
      reporter: { id: 'client-1', name: 'Leila' },
      booking: {
        id: 'booking-1',
        number: 'DPN-26-000001',
        status: 'ACCEPTED',
        scheduledAt: new Date(NOW + DAY).toISOString(),
        client: { id: 'client-1', name: 'Leila' },
        provider: { id: 'profile-1', name: 'Sami' },
      },
    });
    // The query itself does not ask for an email, a phone or a password hash.
    expect(JSON.stringify(db.lastSelect)).not.toMatch(/email|phone|passwordHash/);
  });

  it('gives the number of reports in each status, whatever the filter', async () => {
    db.reports = [
      makeReport(1, 'OPEN'),
      makeReport(2, 'OPEN'),
      makeReport(3, 'IN_REVIEW'),
      makeReport(4, 'RESOLVED'),
    ];

    const all = await (await list()).json();
    const filtered = await (await list('?status=RESOLVED')).json();

    expect(all.counts).toEqual({ OPEN: 2, IN_REVIEW: 1, RESOLVED: 1, REJECTED: 0 });
    expect(filtered.counts).toEqual(all.counts);
    expect(filtered.total).toBe(1);
  });

  it('gives all four counts at 0 when there is no report', async () => {
    const body = await (await list()).json();

    expect(body.counts).toEqual({ OPEN: 0, IN_REVIEW: 0, RESOLVED: 0, REJECTED: 0 });
  });

  it('filters on the status', async () => {
    db.reports = [makeReport(1, 'OPEN'), makeReport(2, 'RESOLVED'), makeReport(3, 'OPEN')];

    const body = await (await list('?status=OPEN')).json();

    expect(body.total).toBe(2);
    expect(body.items.every((item: { status: string }) => item.status === 'OPEN')).toBe(true);
  });

  it('pages without repeating or skipping a report', async () => {
    db.reports = Array.from({ length: 5 }, (_unused, index) => makeReport(index + 1));

    const first = await (await list('?page=1&limit=2')).json();
    const second = await (await list('?page=2&limit=2')).json();
    const third = await (await list('?page=3&limit=2')).json();
    const ids = [...first.items, ...second.items, ...third.items].map(
      (item: { id: string }) => item.id,
    );

    expect(ids).toEqual(['report-001', 'report-002', 'report-003', 'report-004', 'report-005']);
    expect(first.total).toBe(5);
  });

  it('answers 400 for a bad status, page or limit', async () => {
    for (const query of ['?status=DONE', '?page=0', '?limit=51', '?limit=abc']) {
      const response = await list(query);
      expect(response.status, query).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
  });
});

describe('GET /api/admin/reports: the search by booking number', () => {
  beforeEach(() => {
    db.reports = [makeReport(1), makeReport(2, 'RESOLVED'), makeReport(12), makeReport(123)];
  });

  const ids = async (query: string) =>
    ((await (await list(query)).json()).items as { id: string }[]).map((item) => item.id);

  it('shows the number of the booking in every report', async () => {
    const { items } = await (await list()).json();
    expect(items.map((item: { booking: { number: string } }) => item.booking.number)).toEqual([
      'DPN-26-000001',
      'DPN-26-000002',
      'DPN-26-000012',
      'DPN-26-000123',
    ]);
  });

  it('finds a report from the whole number, or from a part of it', async () => {
    expect(await ids('?q=DPN-26-000002')).toEqual(['report-002']);
    expect(await ids('?q=26-000123')).toEqual(['report-123']);
    expect(await ids('?q=000012')).toEqual(['report-012']);
  });

  it('ignores the case and the spaces around the number', async () => {
    expect(await ids('?q=%20dpn-26-000002%20')).toEqual(['report-002']);
  });

  it('lists everything without a search, or with an empty one', async () => {
    expect(await ids('')).toHaveLength(4);
    expect(await ids('?q=')).toHaveLength(4);
    expect(await ids('?q=%20%20')).toHaveLength(4);
  });

  it('finds nothing for a number that does not exist', async () => {
    const body = await (await list('?q=DPN-99-000001')).json();
    expect(body.items).toEqual([]);
    expect(body.total).toBe(0);
  });

  it('works with a status filter, and the counts do not depend on the search', async () => {
    expect(await ids('?q=000002&status=OPEN')).toEqual([]);
    expect(await ids('?q=000002&status=RESOLVED')).toEqual(['report-002']);
    const body = await (await list('?q=DPN-26-000002')).json();
    expect(body.counts).toEqual({ OPEN: 3, IN_REVIEW: 0, RESOLVED: 1, REJECTED: 0 });
  });

  it('answers 400 for a search that is too long', async () => {
    const response = await list(`?q=${'1'.repeat(17)}`);
    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.q).toBeDefined();
  });
});

describe('PATCH /api/admin/reports/[id]: the status', () => {
  it('moves OPEN to IN_REVIEW, answers 200 with the report and writes one log row', async () => {
    db.reports = [makeReport(1)];

    const response = await patch('report-001', { status: 'IN_REVIEW' });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.report.status).toBe('IN_REVIEW');
    expect(db.log).toHaveLength(1);
    expect(db.log[0]).toMatchObject({
      adminId: 'admin-1',
      action: 'REPORT_STATUS_CHANGED',
      targetType: 'REPORT',
      targetId: 'report-001',
      note: 'OPEN -> IN_REVIEW',
    });
  });

  it.each([
    ['OPEN', 'RESOLVED'],
    ['OPEN', 'REJECTED'],
    ['IN_REVIEW', 'RESOLVED'],
    ['IN_REVIEW', 'REJECTED'],
  ])('allows %s to %s', async (from, to) => {
    db.reports = [makeReport(1, from)];

    const response = await patch('report-001', { status: to });

    expect(response.status).toBe(200);
    expect(reports()[0].status).toBe(to);
  });

  it.each([
    ['IN_REVIEW', 'IN_REVIEW'],
    ['RESOLVED', 'IN_REVIEW'],
    ['RESOLVED', 'REJECTED'],
    ['REJECTED', 'RESOLVED'],
    ['REJECTED', 'IN_REVIEW'],
    ['RESOLVED', 'RESOLVED'],
  ])(
    'answers 409 INVALID_TRANSITION for %s to %s, and changes and logs nothing',
    async (from, to) => {
      db.reports = [makeReport(1, from)];

      const response = await patch('report-001', { status: to });

      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('INVALID_TRANSITION');
      expect(reports()[0].status).toBe(from);
      expect(db.log).toHaveLength(0);
    },
  );

  it('keeps the note on the report and sets the closing date when it is resolved', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    db.reports = [makeReport(1, 'IN_REVIEW')];

    const body = await (
      await patch('report-001', { status: 'RESOLVED', adminNote: 'Refunded 40 DT.' })
    ).json();
    vi.useRealTimers();

    expect(body.report.adminNote).toBe('Refunded 40 DT.');
    expect(body.report.resolvedAt).toBe(new Date(NOW).toISOString());
    expect(reports()[0]).toMatchObject({ adminNote: 'Refunded 40 DT.', resolvedAt: new Date(NOW) });
  });

  it('sets the closing date when it is rejected too, but not when it only goes to IN_REVIEW', async () => {
    db.reports = [makeReport(1), makeReport(2)];

    const rejected = await (await patch('report-001', { status: 'REJECTED' })).json();
    const reviewed = await (
      await patch('report-002', { status: 'IN_REVIEW', adminNote: 'Calling both.' })
    ).json();

    expect(rejected.report.resolvedAt).not.toBeNull();
    expect(reviewed.report.resolvedAt).toBeNull();
    expect(reviewed.report.adminNote).toBe('Calling both.');
  });

  it('keeps the earlier note when a change has no note, and replaces it when it has one', async () => {
    db.reports = [{ ...makeReport(1, 'IN_REVIEW'), adminNote: 'Calling both.' }];

    const kept = await (await patch('report-001', { status: 'RESOLVED' })).json();
    expect(kept.report.adminNote).toBe('Calling both.');

    db.reports = [{ ...makeReport(1, 'IN_REVIEW'), adminNote: 'Calling both.' }];
    const replaced = await (
      await patch('report-001', { status: 'RESOLVED', adminNote: 'Refunded.' })
    ).json();
    expect(replaced.report.adminNote).toBe('Refunded.');
  });

  it('keeps the note of the admin in the log, after the change', async () => {
    db.reports = [makeReport(1, 'IN_REVIEW')];

    await patch('report-001', { status: 'REJECTED', adminNote: 'The booking was paid in full.' });

    expect(db.log[0].note).toBe('IN_REVIEW -> REJECTED: The booking was paid in full.');
  });

  it('answers 404 for a report that does not exist, or whose id is empty or too long, with no log', async () => {
    db.reports = [makeReport(1)];

    for (const id of ['nope', 'x'.repeat(65)]) {
      const response = await patch(id, { status: 'RESOLVED' });
      expect(response.status, id).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
    expect(db.log).toHaveLength(0);
  });

  it('answers 400 for a status that is not allowed, a missing status or a body that is not an object', async () => {
    db.reports = [makeReport(1)];

    for (const body of [
      { status: 'OPEN' },
      { status: 'DONE' },
      {},
      { status: 'RESOLVED', adminNote: 5 },
    ]) {
      expect((await patch('report-001', body)).status, JSON.stringify(body)).toBe(400);
    }
    for (const body of ['not json', '[]', 'null']) {
      expect((await patch('report-001', body)).status, body).toBe(400);
    }
    expect(reports()[0].status).toBe('OPEN');
    expect(db.log).toHaveLength(0);
  });

  it('answers 409 when another admin changed the report in the meantime, and writes no log row', async () => {
    db.reports = [makeReport(1)];
    db.raceTo = 'RESOLVED';

    const response = await patch('report-001', { status: 'IN_REVIEW' });

    expect(response.status).toBe(409);
    expect(reports()[0].status).toBe('RESOLVED');
    expect(db.log).toHaveLength(0);
  });

  it('changes nothing and answers 500 when the log row can not be written (one transaction)', async () => {
    db.reports = [makeReport(1)];
    db.failLog = true;
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await patch('report-001', { status: 'RESOLVED' });
    const body = await response.json();
    quiet.mockRestore();

    expect(response.status).toBe(500);
    expect(body.error.code).toBe('INTERNAL_ERROR');
    expect(JSON.stringify(body)).not.toMatch(/insert failed/);
    expect(reports()[0].status).toBe('OPEN');
    expect(db.log).toHaveLength(0);
  });

  it('answers 403 to a client and does not touch the report', async () => {
    db.reports = [makeReport(1)];

    const response = await patch(
      'report-001',
      { status: 'RESOLVED' },
      await signToken({ userId: 'client-1', role: 'CLIENT' }),
    );

    expect(response.status).toBe(403);
    expect(reports()[0].status).toBe('OPEN');
    expect(db.log).toHaveLength(0);
  });
});

describe('PATCH /api/admin/reports/[id]: the notification', () => {
  it.each([
    ['IN_REVIEW', 'Signalement en cours d’examen'],
    ['RESOLVED', 'Signalement résolu'],
    ['REJECTED', 'Signalement rejeté'],
  ])('tells the author, once, when the report becomes %s', async (status, title) => {
    db.reports = [makeReport(1)];

    await patch('report-001', { status, adminNote: 'private words' });

    expect(db.notifications).toHaveLength(1);
    expect(db.notifications[0]).toMatchObject({
      userId: 'client-1',
      type: 'REPORT_STATUS_CHANGED',
      title,
      data: { reportId: 'report-001', bookingId: 'booking-1' },
    });
    expect(JSON.stringify(db.notifications[0])).not.toContain('private words');
  });

  it('tells a provider who wrote the report, not the client of the booking', async () => {
    db.reports = [{ ...makeReport(1), reporter: { id: 'provider-user-1', name: 'Sami' } }];

    await patch('report-001', { status: 'RESOLVED' });

    expect(db.notifications.map((item) => item.userId)).toEqual(['provider-user-1']);
  });

  it('tells nobody when nothing changed (404 and 409)', async () => {
    db.reports = [makeReport(1, 'RESOLVED')];

    await patch('report-001', { status: 'REJECTED' });
    await patch('report-999', { status: 'REJECTED' });

    expect(db.notifications).toHaveLength(0);
  });

  it('changes nothing and answers 500 when the notification can not be written', async () => {
    db.reports = [makeReport(1)];
    db.failNotify = true;
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await patch('report-001', { status: 'RESOLVED' });
    quiet.mockRestore();

    expect(response.status).toBe(500);
    expect(reports()[0].status).toBe('OPEN');
    expect(db.log).toHaveLength(0);
    expect(db.notifications).toHaveLength(0);
  });
});
