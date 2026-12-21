import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/admin/stats/route';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake that runs the queries of the route over in-memory lists,
// so the filters of the real queries (the weeks, the groups) are really exercised.
type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  createdAt: Date;
};

const db = vi.hoisted(() => ({
  users: [] as Record<string, unknown>[],
  profiles: [] as { status: string; governorate?: string | null }[],
  bookings: [] as { status: string; createdAt: Date }[],
  reviews: [] as { rating: number }[],
  reports: [] as { status: string }[],
  // What the average of the closing times answers: seconds as a number, a string or a decimal, or null.
  closingSeconds: null as unknown,
}));

function groupCount(rows: Record<string, unknown>[], field: string) {
  const counts = new Map<unknown, number>();
  for (const row of rows) counts.set(row[field], (counts.get(row[field]) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ [field]: value, _count: { _all: count } }));
}

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    groupBy: vi.fn(async ({ by }: { by: string[] }) => groupCount(db.users, by[0])),
  },
  providerProfile: {
    groupBy: vi.fn(async ({ by }: { by: string[] }) => groupCount(db.profiles, by[0])),
  },
  booking: {
    groupBy: vi.fn(async ({ by }: { by: string[] }) => groupCount(db.bookings, by[0])),
    count: vi.fn(
      async ({ where }: { where: { createdAt: { gte: Date; lt: Date } } }) =>
        db.bookings.filter(
          (booking) =>
            booking.createdAt >= where.createdAt.gte && booking.createdAt < where.createdAt.lt,
        ).length,
    ),
  },
  // The one raw query of the route: the average time between the creation and the closing of a report.
  $queryRaw: vi.fn(async () => [{ seconds: db.closingSeconds }]),
  report: {
    count: vi.fn(
      async ({ where }: { where: { status: { in: string[] } } }) =>
        db.reports.filter((report) => where.status.in.includes(report.status)).length,
    ),
  },
  review: {
    aggregate: vi.fn(async () => ({
      _count: { _all: db.reviews.length },
      _avg: {
        rating: db.reviews.length
          ? db.reviews.reduce((sum, review) => sum + review.rating, 0) / db.reviews.length
          : null,
      },
    })),
  },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-admin-stats-tests-0123456789abcdef';
const NOW = new Date('2026-12-09T10:00:00Z'); // a Wednesday; this week starts Monday 2026-12-07 in Tunis

const person = (id: string, role: string): UserRow => ({
  id,
  name: `User ${id}`,
  email: `${id}@proxiservice.tn`,
  phone: '+21622123456',
  role,
  createdAt: new Date('2026-12-01T10:00:00Z'),
});

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  db.users = [
    person('admin-1', 'ADMIN'),
    person('client-1', 'CLIENT'),
    person('provider-1', 'PROVIDER'),
  ];
  db.profiles = [];
  db.bookings = [];
  db.reviews = [];
  db.reports = [];
  db.closingSeconds = null;
  for (const mock of [
    prismaMock.user.groupBy,
    prismaMock.providerProfile.groupBy,
    prismaMock.booking.groupBy,
    prismaMock.booking.count,
    prismaMock.review.aggregate,
  ]) {
    mock.mockClear();
  }
  // Behaves like Prisma for the guard: finds the user by id and returns the fields asked for.
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

async function stats(token?: string): Promise<Response> {
  return GET(
    new Request('http://localhost/api/admin/stats', {
      headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
    }),
  );
}
const adminToken = () => signToken({ userId: 'admin-1', role: 'ADMIN' });

describe('GET /api/admin/stats: who can call it', () => {
  it('answers 401 without a token, with the same answer as every protected route', async () => {
    const response = await stats();

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' },
    });
  });

  it('answers 401 for a garbage token', async () => {
    expect((await stats('garbage')).status).toBe(401);
  });

  it.each([
    ['a client', 'client-1', 'CLIENT'],
    ['a provider', 'provider-1', 'PROVIDER'],
  ] as const)('answers 403 for %s, with the exact body', async (_who, userId, role) => {
    const response = await stats(await signToken({ userId, role }));

    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'FORBIDDEN', message: "You don't have access to this." },
    });
  });

  it('does not count anything for someone who is not an admin', async () => {
    await stats(await signToken({ userId: 'client-1', role: 'CLIENT' }));
    await stats();

    expect(prismaMock.user.groupBy).not.toHaveBeenCalled();
    expect(prismaMock.booking.count).not.toHaveBeenCalled();
  });

  it('answers 403 to a token that says ADMIN when the database says CLIENT (the role is read from the database)', async () => {
    const token = await signToken({ userId: 'client-1', role: 'ADMIN' });

    expect((await stats(token)).status).toBe(403);
  });

  it('answers 200 for an admin, never cached', async () => {
    const response = await stats(await adminToken());

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('content-type')).toMatch(/application\/json/);
  });
});

describe('GET /api/admin/stats: the answer', () => {
  it('has exactly the documented shape, with every key present when there is no data', async () => {
    const body = await (await stats(await adminToken())).json();

    expect(Object.keys(body)).toEqual(['stats']);
    expect(body.stats).toEqual({
      users: { total: 3, clients: 1, providers: 1, admins: 1 },
      providers: { pending: 0, approved: 0, suspended: 0 },
      reviews: { count: 0, average: null },
      bookings: {
        thisWeek: 0,
        byStatus: {
          PENDING: 0,
          ACCEPTED: 0,
          DECLINED: 0,
          IN_PROGRESS: 0,
          COMPLETED: 0,
          CANCELLED: 0,
        },
      },
      reports: { open: 0, avgResolutionDays: null },
      bookingsPerWeek: [
        '2026-10-19',
        '2026-10-26',
        '2026-11-02',
        '2026-11-09',
        '2026-11-16',
        '2026-11-23',
        '2026-11-30',
        '2026-12-07',
      ].map((weekStart) => ({ weekStart, count: 0 })),
      providersByGovernorate: [],
    });
  });

  it('has the keys in the documented order, with the reports before the weeks', async () => {
    const { stats: result } = await (await stats(await adminToken())).json();

    expect(Object.keys(result)).toEqual([
      'users',
      'providers',
      'reviews',
      'bookings',
      'reports',
      'bookingsPerWeek',
      'providersByGovernorate',
    ]);
  });

  it('counts as open the reports that are OPEN or IN_REVIEW, and not the closed ones', async () => {
    db.reports = [
      { status: 'OPEN' },
      { status: 'OPEN' },
      { status: 'IN_REVIEW' },
      { status: 'RESOLVED' },
      { status: 'RESOLVED' },
      { status: 'REJECTED' },
    ];

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.reports).toEqual({ open: 3, avgResolutionDays: null });
  });

  it('gives the average time to close a report in days with one decimal', async () => {
    // 1.6 days = 138 240 seconds; the database may answer a number, a string or a decimal object.
    for (const seconds of [138_240, '138240.0000', { toString: () => '138240' }]) {
      db.closingSeconds = seconds;

      const { stats: result } = await (await stats(await adminToken())).json();

      expect(result.reports.avgResolutionDays).toBe(1.6);
    }
  });

  it('rounds the average to one decimal, and gives 0 for reports closed at once', async () => {
    db.closingSeconds = 100_000; // 1.157 days
    expect((await (await stats(await adminToken())).json()).stats.reports.avgResolutionDays).toBe(
      1.2,
    );

    db.closingSeconds = 0;
    expect((await (await stats(await adminToken())).json()).stats.reports.avgResolutionDays).toBe(
      0,
    );
  });

  it('gives null when the average is not a number', async () => {
    db.closingSeconds = 'not a number';

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.reports.avgResolutionDays).toBeNull();
  });

  it('counts the users by role', async () => {
    db.users.push(
      ...Array.from({ length: 4 }, (_unused, index) => person(`c${index}`, 'CLIENT')),
      ...Array.from({ length: 20 }, (_unused, index) => person(`p${index}`, 'PROVIDER')),
    );

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.users).toEqual({ total: 27, clients: 5, providers: 21, admins: 1 });
  });

  it('counts the providers by status', async () => {
    db.profiles = [
      ...Array.from({ length: 21 }, () => ({ status: 'APPROVED' })),
      { status: 'PENDING' },
      { status: 'PENDING' },
      { status: 'SUSPENDED' },
    ];

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.providers).toEqual({ pending: 2, approved: 21, suspended: 1 });
  });

  it('counts the bookings by status, all six statuses always present', async () => {
    const at = new Date('2026-12-08T10:00:00Z');
    db.bookings = [
      { status: 'PENDING', createdAt: at },
      { status: 'PENDING', createdAt: at },
      { status: 'COMPLETED', createdAt: at },
      { status: 'CANCELLED', createdAt: at },
    ];

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.bookings.byStatus).toEqual({
      PENDING: 2,
      ACCEPTED: 0,
      DECLINED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 1,
      CANCELLED: 1,
    });
  });

  it.each([
    [[5, 4, 4], 4.3],
    [[5], 5],
    [[5, 5, 4], 4.7],
    [[1, 2], 1.5],
    [[3, 4, 4, 4], 3.8],
  ])('rounds the average of the ratings %j to one decimal: %s', async (ratings, expected) => {
    db.reviews = ratings.map((rating) => ({ rating }));

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.reviews).toEqual({ count: ratings.length, average: expected });
  });

  it('gives a null average, and not 0, when there is no review', async () => {
    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.reviews.average).toBeNull();
    expect(result.reviews.count).toBe(0);
  });
});

describe('GET /api/admin/stats: bookings per week', () => {
  async function perWeek() {
    const { stats: result } = await (await stats(await adminToken())).json();
    return result as {
      bookings: { thisWeek: number };
      bookingsPerWeek: { weekStart: string; count: number }[];
    };
  }
  const bookingAt = (iso: string) => ({ status: 'PENDING', createdAt: new Date(iso) });

  it('gives 8 weeks, oldest first, with 0 for the weeks without a booking', async () => {
    db.bookings = [bookingAt('2026-11-17T09:00:00Z'), bookingAt('2026-12-08T09:00:00Z')];

    const { bookingsPerWeek } = await perWeek();

    expect(bookingsPerWeek).toHaveLength(8);
    expect(bookingsPerWeek.map((week) => week.weekStart)).toEqual(
      [...bookingsPerWeek.map((week) => week.weekStart)].sort(),
    );
    expect(bookingsPerWeek.map((week) => week.count)).toEqual([0, 0, 0, 0, 1, 0, 0, 1]);
  });

  it('puts a booking of Sunday 23:59 (Tunis) in the old week and one of Monday 00:00 (Tunis) in the new week', async () => {
    db.bookings = [
      bookingAt('2026-12-06T22:59:00Z'), // Sunday 23:59 in Tunis
      bookingAt('2026-12-06T22:59:59.999Z'), // the very last millisecond of that Sunday
      bookingAt('2026-12-06T23:00:00Z'), // Monday 00:00 in Tunis
    ];

    const { bookingsPerWeek, bookings } = await perWeek();

    expect(bookingsPerWeek.find((week) => week.weekStart === '2026-11-30')?.count).toBe(2);
    expect(bookingsPerWeek.find((week) => week.weekStart === '2026-12-07')?.count).toBe(1);
    expect(bookings.thisWeek).toBe(1);
  });

  it('counts the first instant of the oldest week, and not the instant before it', async () => {
    db.bookings = [
      bookingAt('2026-10-18T22:59:59.999Z'), // just before Monday 2026-10-19 00:00 in Tunis: out of the chart
      bookingAt('2026-10-18T23:00:00Z'), // Monday 2026-10-19 00:00 in Tunis: the first week
    ];

    const { bookingsPerWeek } = await perWeek();

    expect(bookingsPerWeek[0]).toEqual({ weekStart: '2026-10-19', count: 1 });
    expect(bookingsPerWeek.reduce((sum, week) => sum + week.count, 0)).toBe(1);
  });

  it('leaves out a booking that is after the end of this week', async () => {
    db.bookings = [bookingAt('2026-12-13T23:00:00Z')]; // next Monday 00:00 in Tunis

    const { bookingsPerWeek, bookings } = await perWeek();

    expect(bookingsPerWeek.every((week) => week.count === 0)).toBe(true);
    expect(bookings.thisWeek).toBe(0);
  });

  it('thisWeek is the last week of the chart', async () => {
    db.bookings = Array.from({ length: 5 }, () => bookingAt('2026-12-09T08:00:00Z'));

    const { bookingsPerWeek, bookings } = await perWeek();

    expect(bookings.thisWeek).toBe(5);
    expect(bookingsPerWeek[7]).toEqual({ weekStart: '2026-12-07', count: 5 });
  });

  it('on a Sunday evening in Tunis the week is not over yet', async () => {
    vi.setSystemTime(new Date('2026-12-06T22:30:00Z')); // Sunday 23:30 in Tunis
    db.bookings = [bookingAt('2026-12-06T22:00:00Z')];

    const { bookingsPerWeek, bookings } = await perWeek();

    expect(bookingsPerWeek[7].weekStart).toBe('2026-11-30');
    expect(bookings.thisWeek).toBe(1);
  });

  it('on Monday 00:00 in Tunis a new week has started, and it is empty', async () => {
    vi.setSystemTime(new Date('2026-12-06T23:00:00Z')); // Monday 00:00 in Tunis
    db.bookings = [bookingAt('2026-12-06T22:00:00Z')];

    const { bookingsPerWeek, bookings } = await perWeek();

    expect(bookingsPerWeek[7]).toEqual({ weekStart: '2026-12-07', count: 0 });
    expect(bookingsPerWeek[6]).toEqual({ weekStart: '2026-11-30', count: 1 });
    expect(bookings.thisWeek).toBe(0);
  });

  it('counts the weeks by the date the booking was made (createdAt), not the date of the service', async () => {
    db.bookings = [{ status: 'ACCEPTED', createdAt: new Date('2026-11-10T09:00:00Z') }];

    const { bookingsPerWeek } = await perWeek();

    expect(bookingsPerWeek.find((week) => week.weekStart === '2026-11-09')?.count).toBe(1);
    expect(prismaMock.booking.count.mock.calls[0][0].where).toHaveProperty('createdAt');
  });
});

describe('GET /api/admin/stats: it counts in the database', () => {
  it('uses groupBy, count and aggregate and loads no row', async () => {
    await stats(await adminToken());

    expect(prismaMock.user.groupBy).toHaveBeenCalledTimes(1);
    // One by status, one by governorate.
    expect(prismaMock.providerProfile.groupBy).toHaveBeenCalledTimes(2);
    expect(prismaMock.booking.groupBy).toHaveBeenCalledTimes(1);
    expect(prismaMock.review.aggregate).toHaveBeenCalledTimes(1);
    expect(prismaMock.booking.count).toHaveBeenCalledTimes(8); // one per week
    // The fake has no findMany at all: loading rows would have thrown.
    expect(prismaMock.booking).not.toHaveProperty('findMany');
    expect(prismaMock.user.findUnique).toHaveBeenCalledTimes(1); // only the guard reads one user
  });

  it('never sends a password hash, an email or a phone', async () => {
    db.users.push({ ...person('x', 'CLIENT'), passwordHash: 'secret-hash' });

    const text = await (await stats(await adminToken())).text();

    expect(text).not.toMatch(/passwordHash|secret-hash|@proxiservice|\+216/);
  });

  it('exports only GET', async () => {
    const routeModule = await import('@/app/api/admin/stats/route');

    expect(Object.keys(routeModule)).toEqual(['GET']);
  });
});

describe('GET /api/admin/stats: providers by governorate', () => {
  it('counts the providers of each governorate, most first, the same count in code order', async () => {
    db.profiles = [
      { status: 'APPROVED', governorate: 'SFAX' },
      { status: 'PENDING', governorate: 'SFAX' },
      { status: 'SUSPENDED', governorate: 'SFAX' },
      { status: 'APPROVED', governorate: 'TUNIS' },
      { status: 'APPROVED', governorate: 'TUNIS' },
      { status: 'APPROVED', governorate: 'GABES' },
      { status: 'APPROVED', governorate: 'BIZERTE' },
    ];

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.providersByGovernorate).toEqual([
      { governorate: 'SFAX', count: 3 },
      { governorate: 'TUNIS', count: 2 },
      { governorate: 'BIZERTE', count: 1 },
      { governorate: 'GABES', count: 1 },
    ]);
  });

  it('puts the providers without a position yet in a null row, always last', async () => {
    db.profiles = [
      { status: 'PENDING', governorate: null },
      { status: 'PENDING', governorate: null },
      { status: 'PENDING', governorate: null },
      { status: 'APPROVED', governorate: 'SOUSSE' },
    ];

    const { stats: result } = await (await stats(await adminToken())).json();

    expect(result.providersByGovernorate).toEqual([
      { governorate: 'SOUSSE', count: 1 },
      { governorate: null, count: 3 },
    ]);
  });

  it('groups by governorate in the database', async () => {
    await stats(await adminToken());

    expect(prismaMock.providerProfile.groupBy).toHaveBeenCalledWith({
      by: ['governorate'],
      _count: { _all: true },
    });
  });
});
