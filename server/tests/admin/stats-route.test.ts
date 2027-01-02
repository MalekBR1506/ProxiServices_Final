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
  profiles: [] as {
    status: string;
    id?: string;
    governorate?: string | null;
    area?: string | null;
  }[],
  bookings: [] as {
    status: string;
    createdAt: Date;
    serviceId?: string | null;
    providerId?: string;
  }[],
  services: [] as { id: string; category: Record<string, string> }[],
  reviews: [] as { rating: number }[],
  reports: [] as { status: string; resolvedAt?: Date | null }[],
  // What the average of the closing times answers: seconds as a number, a string or a decimal, or null.
  closingSeconds: null as unknown,
}));

// The `where` of the route, applied like Prisma: a date range { gte, lt }, a list { in }, { not } and
// a plain value. A row without the field counts as null.
function matches(row: Record<string, unknown>, where: Record<string, unknown> = {}) {
  return Object.entries(where).every(([key, rule]) => {
    const value = row[key] ?? null;
    if (rule !== null && typeof rule === 'object' && !(rule instanceof Date)) {
      const r = rule as { gte?: Date; lt?: Date; in?: unknown[]; not?: unknown };
      if (r.gte !== undefined && !(value instanceof Date && value >= r.gte)) return false;
      if (r.lt !== undefined && !(value instanceof Date && value < r.lt)) return false;
      if (r.in !== undefined && !r.in.includes(value)) return false;
      if ('not' in r && value === r.not) return false;
      return true;
    }
    return value === rule;
  });
}

function groupCount(
  rows: Record<string, unknown>[],
  field: string,
  where?: Record<string, unknown>,
) {
  const counts = new Map<unknown, number>();
  for (const row of rows.filter((candidate) => matches(candidate, where))) {
    counts.set(row[field], (counts.get(row[field]) ?? 0) + 1);
  }
  return [...counts].map(([value, count]) => ({ [field]: value, _count: { _all: count } }));
}

type GroupArgs = { by: string[]; where?: Record<string, unknown> };

const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(),
    groupBy: vi.fn(async ({ by, where }: GroupArgs) => groupCount(db.users, by[0], where)),
  },
  providerProfile: {
    groupBy: vi.fn(async ({ by, where }: GroupArgs) => groupCount(db.profiles, by[0], where)),
    // Only the labels of the ranking: { id, area, governorate } of the providers asked for.
    findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
      db.profiles
        .filter((profile) => profile.id !== undefined && where.id.in.includes(profile.id))
        .map((profile) => ({
          id: profile.id,
          area: profile.area ?? null,
          governorate: profile.governorate ?? null,
        })),
    ),
  },
  service: {
    findMany: vi.fn(async ({ where }: { where: { id: { in: string[] } } }) =>
      db.services.filter((service) => where.id.in.includes(service.id)),
    ),
  },
  booking: {
    groupBy: vi.fn(async ({ by, where }: GroupArgs) => groupCount(db.bookings, by[0], where)),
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
      async ({ where }: { where: Record<string, unknown> }) =>
        db.reports.filter((report) => matches(report, where)).length,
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
const NO_BOOKINGS = {
  PENDING: 0,
  ACCEPTED: 0,
  DECLINED: 0,
  IN_PROGRESS: 0,
  COMPLETED: 0,
  CANCELLED: 0,
  // A request nobody answered in time (I21).
  EXPIRED: 0,
};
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
  db.services = [];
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
          EXPIRED: 0,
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
      // The default period: the 7 days up to today (Wednesday 9 December) in Tunis.
      period: {
        period: '7d',
        unit: 'day',
        from: '2026-12-03',
        to: '2026-12-09',
        newClients: 0,
        newProviders: 0,
        pendingProviders: 0,
        bookings: {
          total: 0,
          byStatus: NO_BOOKINGS,
          completionRate: null,
          cancellationRate: null,
          series: ['03', '04', '05', '06', '07', '08', '09'].map((day) => ({
            start: `2026-12-${day}`,
            total: 0,
            byStatus: NO_BOOKINGS,
          })),
        },
        topTrades: [],
        topAreas: [],
        reports: { open: 0, resolved: 0, avgResolutionDays: null },
      },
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
      'period',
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

  it('counts the bookings by status, all seven statuses always present', async () => {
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
      EXPIRED: 0,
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

    // All time by role, then the new accounts of the period by role.
    expect(prismaMock.user.groupBy).toHaveBeenCalledTimes(2);
    // One by status, one by governorate.
    expect(prismaMock.providerProfile.groupBy).toHaveBeenCalledTimes(2);
    // All time by status; the period by status; one per day of the chart (7); by service; by provider.
    expect(prismaMock.booking.groupBy).toHaveBeenCalledTimes(11);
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

// ---------- The period (?period=7d|30d|12m) ----------

async function statsFor(query: string, token?: string): Promise<Response> {
  return GET(
    new Request(`http://localhost/api/admin/stats${query}`, {
      headers: { Authorization: `Bearer ${token ?? (await adminToken())}` },
    }),
  );
}
const periodOf = async (query: string) => (await (await statsFor(query)).json()).stats.period;

const trade = (slug: string, nameFr: string) => ({
  slug,
  nameFr,
  nameAr: `${nameFr} (ar)`,
  nameEn: `${nameFr} (en)`,
  icon: 'tool',
});

// Small fake data around NOW (Wednesday 9 December 2026, 11:00 in Tunis). 7d is 3 to 9 December, 30d is
// 10 November to 9 December, 12m is 1 January to 9 December 2026.
function seedPeriodData() {
  const user = (id: string, role: string, createdAt: string) => ({
    ...person(id, role),
    createdAt: new Date(createdAt),
  });
  // The three users of beforeEach were created on 1 December: in 30d and 12m, not in 7d.
  db.users.push(
    user('client-dec5', 'CLIENT', '2026-12-05T09:00:00Z'),
    user('client-nov20', 'CLIENT', '2026-11-20T09:00:00Z'),
    user('client-mar1', 'CLIENT', '2026-03-01T09:00:00Z'),
    user('client-old', 'CLIENT', '2025-11-30T09:00:00Z'),
    user('provider-dec8', 'PROVIDER', '2026-12-08T09:00:00Z'),
  );
  db.profiles = [
    { id: 'prov-a', status: 'APPROVED', area: 'Ben Arous', governorate: 'BEN_AROUS' },
    { id: 'prov-b', status: 'APPROVED', area: 'Ariana', governorate: 'ARIANA' },
    { id: 'prov-c', status: 'APPROVED', area: 'La Marsa', governorate: 'TUNIS' },
    { id: 'prov-new', status: 'PENDING', area: 'Le Bardo', governorate: 'TUNIS' },
  ];
  db.services = [
    { id: 'svc-plumb', category: trade('plumbing', 'Plomberie') },
    { id: 'svc-elec', category: trade('electricity', 'Électricité') },
    { id: 'svc-paint', category: trade('painting', 'Peinture') },
  ];
  const booking = (
    createdAt: string,
    status: string,
    serviceId: string | null,
    providerId: string,
  ) => ({ createdAt: new Date(createdAt), status, serviceId, providerId });
  db.bookings = [
    booking('2026-12-09T08:00:00Z', 'COMPLETED', 'svc-plumb', 'prov-a'),
    booking('2026-12-04T08:00:00Z', 'COMPLETED', 'svc-plumb', 'prov-a'),
    booking('2026-12-03T08:00:00Z', 'CANCELLED', 'svc-elec', 'prov-b'),
    // Its service was deleted: it counts everywhere but in the top trades.
    booking('2026-12-06T08:00:00Z', 'DECLINED', null, 'prov-b'),
    booking('2026-11-25T08:00:00Z', 'PENDING', 'svc-elec', 'prov-b'),
    // Monday 9 November: in the first week of 30d by its label, but before the period.
    booking('2026-11-09T12:00:00Z', 'COMPLETED', 'svc-plumb', 'prov-a'),
    booking('2026-06-15T08:00:00Z', 'COMPLETED', 'svc-paint', 'prov-c'),
    booking('2025-12-20T08:00:00Z', 'COMPLETED', 'svc-paint', 'prov-c'),
  ];
  db.reports = [
    { status: 'RESOLVED', resolvedAt: new Date('2026-12-05T08:00:00Z') },
    { status: 'REJECTED', resolvedAt: new Date('2026-10-01T08:00:00Z') },
    { status: 'OPEN', resolvedAt: null },
    { status: 'IN_REVIEW', resolvedAt: null },
  ];
}

const counts = (changes: Partial<typeof NO_BOOKINGS>) => ({ ...NO_BOOKINGS, ...changes });

describe('GET /api/admin/stats?period=: the numbers of each period', () => {
  beforeEach(seedPeriodData);

  it('7d is the default, and counts the last 7 days', async () => {
    expect(await periodOf('')).toEqual(await periodOf('?period=7d'));

    const period = await periodOf('?period=7d');
    expect(period).toMatchObject({
      period: '7d',
      unit: 'day',
      from: '2026-12-03',
      to: '2026-12-09',
      newClients: 1,
      newProviders: 1,
      pendingProviders: 1,
    });
    expect(period.bookings).toMatchObject({
      total: 4,
      byStatus: counts({ COMPLETED: 2, CANCELLED: 1, DECLINED: 1 }),
      completionRate: 50,
      cancellationRate: 25,
    });
    expect(period.bookings.series.map((item: { total: number }) => item.total)).toEqual([
      1, 1, 0, 1, 0, 0, 1,
    ]);
    expect(period.bookings.series[0]).toEqual({
      start: '2026-12-03',
      total: 1,
      byStatus: counts({ CANCELLED: 1 }),
    });
  });

  it('7d: the top trades skip the booking without a service, equal areas by name', async () => {
    const period = await periodOf('?period=7d');

    expect(period.topTrades).toEqual([
      { ...trade('plumbing', 'Plomberie'), bookings: 2 },
      { ...trade('electricity', 'Électricité'), bookings: 1 },
    ]);
    expect(period.topAreas).toEqual([
      { area: 'Ariana', governorate: 'ARIANA', bookings: 2 },
      { area: 'Ben Arous', governorate: 'BEN_AROUS', bookings: 2 },
    ]);
  });

  it('30d counts the last 30 days, per week from Monday, without the day before the period', async () => {
    const period = await periodOf('?period=30d');

    expect(period).toMatchObject({
      unit: 'week',
      from: '2026-11-10',
      to: '2026-12-09',
      newClients: 3,
      newProviders: 2,
    });
    expect(period.bookings.total).toBe(5);
    expect(
      period.bookings.series.map((item: { start: string; total: number }) => [
        item.start,
        item.total,
      ]),
    ).toEqual([
      ['2026-11-09', 0],
      ['2026-11-16', 0],
      ['2026-11-23', 1],
      ['2026-11-30', 3],
      ['2026-12-07', 1],
    ]);
    expect(period.bookings.completionRate).toBe(40);
    expect(period.bookings.cancellationRate).toBe(20);
  });

  it('12m counts this month and the 11 before, per month', async () => {
    const period = await periodOf('?period=12m');

    expect(period).toMatchObject({
      unit: 'month',
      from: '2026-01-01',
      newClients: 4,
      newProviders: 2,
    });
    expect(period.bookings.total).toBe(7);
    expect(period.bookings.series).toHaveLength(12);
    const byMonth = Object.fromEntries(
      period.bookings.series.map((item: { start: string; total: number }) => [
        item.start,
        item.total,
      ]),
    );
    expect(byMonth['2026-06-01']).toBe(1);
    expect(byMonth['2026-11-01']).toBe(2);
    expect(byMonth['2026-12-01']).toBe(4);
    expect(period.topTrades.map((item: { slug: string }) => item.slug)).toEqual([
      'plumbing',
      'electricity',
      'painting',
    ]);
    expect(period.topTrades[0].bookings).toBe(3);
  });

  it.each(['7d', '30d', '12m'])('%s: the series adds up to the total', async (key) => {
    const period = await periodOf(`?period=${key}`);
    const sum = period.bookings.series.reduce(
      (total: number, item: { total: number }) => total + item.total,
      0,
    );

    expect(sum).toBe(period.bookings.total);
  });

  it('counts the reports closed in the period; the open ones are now', async () => {
    expect((await periodOf('?period=7d')).reports).toEqual({
      open: 2,
      resolved: 1,
      avgResolutionDays: null,
    });
    expect((await periodOf('?period=12m')).reports.resolved).toBe(2);
  });

  it('asks the database for the average time of the reports closed in the period only', async () => {
    db.closingSeconds = 43_200; // 12 hours
    const period = await periodOf('?period=7d');

    expect(period.reports.avgResolutionDays).toBe(0.5);
    // The second raw query is the one of the period: its two values are the start and the end.
    const [, start, end] = prismaMock.$queryRaw.mock.calls[1] as unknown as [unknown, Date, Date];
    expect(start.toISOString()).toBe('2026-12-02T23:00:00.000Z');
    expect(end.toISOString()).toBe('2026-12-09T23:00:00.000Z');
  });

  it('gives null rates, empty rankings and zeros when there is no booking', async () => {
    db.bookings = [];
    prismaMock.service.findMany.mockClear();
    const period = await periodOf('?period=30d');

    expect(period.bookings.total).toBe(0);
    expect(period.bookings.completionRate).toBeNull();
    expect(period.bookings.cancellationRate).toBeNull();
    expect(period.topTrades).toEqual([]);
    expect(period.topAreas).toEqual([]);
    expect(prismaMock.service.findMany).not.toHaveBeenCalled();
  });

  it('keeps only the top 5 of a ranking', async () => {
    // One booking for each of the 7 providers, and a second one for A to E: F and G are left out.
    db.bookings = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((letter) => ({
      createdAt: new Date('2026-12-08T08:00:00Z'),
      status: 'PENDING',
      serviceId: null,
      providerId: `prov-${letter}`,
    }));
    db.bookings.push(
      ...['A', 'B', 'C', 'D', 'E'].map((letter) => ({
        createdAt: new Date('2026-12-08T09:00:00Z'),
        status: 'PENDING',
        serviceId: null,
        providerId: `prov-${letter}`,
      })),
    );
    db.profiles = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((letter) => ({
      id: `prov-${letter}`,
      status: 'APPROVED',
      area: `Zone ${letter}`,
      governorate: 'SFAX',
    }));

    const period = await periodOf('?period=7d');

    expect(period.topAreas).toHaveLength(5);
    expect(period.topAreas.map((item: { area: string }) => item.area)).toEqual(
      ['A', 'B', 'C', 'D', 'E'].map((letter) => `Zone ${letter}`),
    );
  });

  it('keeps two areas of the same name in two governorates apart, and skips a provider without one', async () => {
    db.bookings = ['x', 'y', 'y', 'z'].map((id) => ({
      createdAt: new Date('2026-12-08T08:00:00Z'),
      status: 'PENDING',
      serviceId: null,
      providerId: `prov-${id}`,
    }));
    db.profiles = [
      { id: 'prov-x', status: 'APPROVED', area: 'El Menzah', governorate: 'TUNIS' },
      { id: 'prov-y', status: 'APPROVED', area: 'El Menzah', governorate: 'ARIANA' },
      { id: 'prov-z', status: 'PENDING', area: null, governorate: null },
    ];

    const period = await periodOf('?period=7d');

    expect(period.topAreas).toEqual([
      { area: 'El Menzah', governorate: 'ARIANA', bookings: 2 },
      { area: 'El Menzah', governorate: 'TUNIS', bookings: 1 },
    ]);
  });

  it('keeps every field it returned before the period was added', async () => {
    const { stats: result } = await (await statsFor('?period=12m')).json();

    expect(result.users).toEqual({ total: 8, clients: 5, providers: 2, admins: 1 });
    expect(result.bookingsPerWeek).toHaveLength(8);
    expect(result.reports.open).toBe(2);
    expect(result.bookings.byStatus.COMPLETED).toBe(5);
  });

  it('never sends a name, an email, a phone or an address', async () => {
    const text = await (await statsFor('?period=12m')).text();

    expect(text).not.toMatch(/User |@proxiservice|\+216|address|clientId|providerId|serviceId/);
  });
});

describe('GET /api/admin/stats?period=: Tunisia time at the day boundary', () => {
  it('a booking of 00:30 in Tunis on the first day is in 7d, one of 23:59 the day before is not', async () => {
    db.bookings = [
      { createdAt: new Date('2026-12-02T23:30:00Z'), status: 'PENDING' }, // 3 Dec, 00:30 Tunis
      { createdAt: new Date('2026-12-02T22:59:59Z'), status: 'PENDING' }, // 2 Dec, 23:59 Tunis
    ];
    const period = await periodOf('?period=7d');

    expect(period.bookings.total).toBe(1);
    expect(period.bookings.series[0]).toMatchObject({ start: '2026-12-03', total: 1 });
  });

  it('puts Monday 00:00 (Tunis) in the new week of 30d and Sunday 23:59 in the old one', async () => {
    db.bookings = [
      { createdAt: new Date('2026-11-29T23:00:00Z'), status: 'PENDING' }, // Mon 30 Nov 00:00
      { createdAt: new Date('2026-11-29T22:59:59Z'), status: 'PENDING' }, // Sun 29 Nov 23:59
    ];
    const series = (await periodOf('?period=30d')).bookings.series;
    const totalOf = (start: string) =>
      series.find((item: { start: string }) => item.start === start).total;

    expect(totalOf('2026-11-30')).toBe(1);
    expect(totalOf('2026-11-23')).toBe(1);
  });

  it('late in the evening UTC it is already the next day in Tunis', async () => {
    vi.setSystemTime(new Date('2026-12-09T23:30:00Z')); // Thursday 10 December, 00:30 in Tunis
    db.bookings = [{ createdAt: new Date('2026-12-09T23:10:00Z'), status: 'PENDING' }];
    const period = await periodOf('?period=7d');

    expect(period.to).toBe('2026-12-10');
    expect(period.from).toBe('2026-12-04');
    expect(period.bookings.series.at(-1)).toMatchObject({ start: '2026-12-10', total: 1 });
  });
});

describe('GET /api/admin/stats?period=: refused', () => {
  it.each(['1y', '7D', '7', '', 'all', '30d,12m'])(
    'answers 400 VALIDATION_ERROR for period=%s, and counts nothing',
    async (value) => {
      const response = await statsFor(`?period=${encodeURIComponent(value)}`);

      expect(response.status).toBe(400);
      expect(response.headers.get('cache-control')).toBe('no-store');
      expect(await response.json()).toEqual({
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Some fields are invalid.',
          fields: { period: 'Must be 7d, 30d or 12m' },
        },
      });
      expect(prismaMock.booking.count).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['a client', 'client-1', 'CLIENT'],
    ['a provider', 'provider-1', 'PROVIDER'],
  ] as const)(
    'answers 403 FORBIDDEN for %s, even with a valid period',
    async (_who, userId, role) => {
      const response = await statsFor('?period=30d', await signToken({ userId, role }));

      expect(response.status).toBe(403);
      expect((await response.json()).error.code).toBe('FORBIDDEN');
      expect(prismaMock.user.groupBy).not.toHaveBeenCalled();
    },
  );
});
