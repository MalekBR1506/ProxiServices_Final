import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as logGET } from '@/app/api/admin/log/route';
import { GET as providersGET } from '@/app/api/admin/providers/route';
import { PATCH as providerPATCH } from '@/app/api/admin/providers/[id]/route';
import { GET as reportsGET } from '@/app/api/admin/reports/route';
import { PATCH as reportPATCH } from '@/app/api/admin/reports/[id]/route';
import { GET as statsGET } from '@/app/api/admin/stats/route';
import { GET as evidenceGET } from '@/app/api/admin/bookings/[id]/evidence/route';
import { POST as decisionPOST } from '@/app/api/admin/reports/[id]/decision/route';
import { DELETE as suspensionDELETE } from '@/app/api/admin/users/[id]/suspension/route';
import {
  GET as warningsGET,
  POST as warningsPOST,
} from '@/app/api/admin/users/[id]/warnings/route';
import { signToken } from '@/lib/auth/session';

// The permissions of the admin API in one table: for EVERY admin route and method, what each kind of
// caller gets. The routes are found in the files of app/api/admin/ (like tests/admin/guard.test.ts), so
// a new admin route that has no line in ROUTES below makes this test fail: nobody can add a route and
// forget to say who may call it.

// ---------- The routes of the files ----------

const ADMIN_FOLDER = fileURLToPath(new URL('../../app/api/admin/', import.meta.url));
const HANDLER = /export\s+async\s+function\s+(GET|POST|PATCH|PUT|DELETE|HEAD|OPTIONS)\b/g;

// "GET /api/admin/stats", "PATCH /api/admin/providers/[id]"... one entry per exported handler.
function routesOfTheFiles(folder: string): string[] {
  const routes: string[] = [];
  for (const entry of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
    const file = entry.replaceAll('\\', '/');
    if (file !== 'route.ts' && !file.endsWith('/route.ts')) continue;
    const url = `/api/admin/${file.slice(0, -'route.ts'.length)}`.replace(/\/$/, '');
    const source = readFileSync(join(folder, entry), 'utf8');
    for (const match of source.matchAll(HANDLER)) routes.push(`${match[1]} ${url}`);
  }
  return routes.sort();
}

// ---------- The fake database ----------

const db = vi.hoisted(() => ({ users: [] as Record<string, unknown>[] }));

// A provider profile that the routes can read and change (the id used by the PATCH case).
const PROFILE = {
  id: 'profile-001',
  bio: 'Bio',
  delegation: 'Ben Arous',
  ratingAvg: 4.5,
  ratingCount: 3,
  status: 'PENDING',
  user: {
    name: 'Sami',
    email: 'sami@proxiservice.tn',
    phone: '+21698765432',
    createdAt: new Date(),
  },
  categories: [],
  _count: { services: 2 },
};

// A report that the routes can read and change (the id used by the PATCH case).
const REPORT = {
  id: 'report-001',
  reason: 'NO_SHOW',
  message: 'The provider never came.',
  status: 'OPEN',
  adminNote: null,
  resolvedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  reporterId: 'client-1',
  reporter: { id: 'client-1', name: 'Leila' },
  booking: {
    id: 'booking-001',
    status: 'ACCEPTED',
    scheduledAt: new Date(),
    clientId: 'client-1',
    provider: { id: 'profile-001', userId: 'provider-approved', user: { name: 'Sami' } },
  },
};

// Everything an admin route reads or writes besides the user of the guard. A caller that is refused must
// leave all of these alone.
const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn(), groupBy: vi.fn(async () => []) },
  providerProfile: {
    groupBy: vi.fn(async () => []),
    count: vi.fn(async () => 0),
    findMany: vi.fn(async () => []),
    findUnique: vi.fn(async () => PROFILE),
    updateMany: vi.fn(async () => ({ count: 1 })),
  },
  adminAction: {
    create: vi.fn(async () => ({ id: 'log-1' })),
    count: vi.fn(async () => 0),
    findMany: vi.fn(async () => []),
  },
  report: {
    count: vi.fn(async () => 0),
    groupBy: vi.fn(async () => []),
    findMany: vi.fn(async () => []),
    findUnique: vi.fn(async () => REPORT),
    findFirst: vi.fn(async () => null),
    updateMany: vi.fn(async () => ({ count: 1 })),
  },
  notification: { create: vi.fn(async () => ({})) },
  userWarning: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  // The average time to close a report: no report is closed.
  $queryRaw: vi.fn(async () => [{ seconds: null }]),
  // The change of a provider and its log row are one transaction: the fake just runs it.
  $transaction: vi.fn(async (run: (tx: unknown) => unknown) => run(prismaMock)),
  booking: {
    groupBy: vi.fn(async () => []),
    count: vi.fn(async () => 0),
    findUnique: vi.fn(async () => null),
  },
  review: { aggregate: vi.fn(async () => ({ _count: { _all: 0 }, _avg: { rating: null } })) },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const dataMocks = [
  prismaMock.user.groupBy,
  prismaMock.providerProfile.groupBy,
  prismaMock.providerProfile.count,
  prismaMock.providerProfile.findMany,
  prismaMock.providerProfile.findUnique,
  prismaMock.providerProfile.updateMany,
  prismaMock.adminAction.create,
  prismaMock.adminAction.count,
  prismaMock.adminAction.findMany,
  prismaMock.report.count,
  prismaMock.report.groupBy,
  prismaMock.$queryRaw,
  prismaMock.report.findMany,
  prismaMock.report.findUnique,
  prismaMock.report.findFirst,
  prismaMock.report.updateMany,
  prismaMock.notification.create,
  prismaMock.userWarning.findMany,
  prismaMock.userWarning.count,
  prismaMock.$transaction,
  prismaMock.booking.groupBy,
  prismaMock.booking.count,
  prismaMock.booking.findUnique,
  prismaMock.review.aggregate,
];
const dataCalls = () => dataMocks.reduce((total, mock) => total + mock.mock.calls.length, 0);

const SECRET = 'test-secret-for-admin-permissions-tests-0123456789abcdef';
const OTHER_SECRET = 'another-secret-for-admin-permissions-tests-0123456789abcdef';

function person(id: string, role: string, status?: string) {
  return {
    id,
    name: `User ${id}`,
    email: `${id}@proxiservice.tn`,
    phone: '+21622123456',
    role,
    providerProfile: status ? { status } : null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
  };
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    person('admin-1', 'ADMIN'),
    person('client-1', 'CLIENT'),
    person('provider-approved', 'PROVIDER', 'APPROVED'),
    person('provider-pending', 'PROVIDER', 'PENDING'),
    person('provider-suspended', 'PROVIDER', 'SUSPENDED'),
    person('demoted-admin', 'CLIENT'), // was an admin: the database says CLIENT now
  ];
  for (const mock of [...dataMocks]) mock.mockClear();
  // Behaves like Prisma for the guard: finds the user by id, returns the fields asked for.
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

// ---------- The routes and what each of them answers to an admin ----------

type Route = { call: (token?: string) => Promise<Response>; admin: number };

function get(handler: (request: Request) => Promise<Response>, url: string): Route['call'] {
  return (token) =>
    handler(
      new Request(`http://localhost${url}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }),
    );
}

// ONE LINE PER ADMIN ROUTE AND METHOD. A route of app/api/admin/ without a line here fails the test.
const ROUTES: Record<string, Route> = {
  'GET /api/admin/stats': { call: get(statsGET, '/api/admin/stats'), admin: 200 },
  'GET /api/admin/log': { call: get(logGET, '/api/admin/log'), admin: 200 },
  'GET /api/admin/providers': { call: get(providersGET, '/api/admin/providers'), admin: 200 },
  'PATCH /api/admin/providers/[id]': {
    call: (token) =>
      providerPATCH(
        new Request('http://localhost/api/admin/providers/profile-001', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ action: 'approve' }),
        }),
        { params: Promise.resolve({ id: 'profile-001' }) },
      ),
    admin: 200,
  },
  'GET /api/admin/reports': { call: get(reportsGET, '/api/admin/reports'), admin: 200 },
  'PATCH /api/admin/reports/[id]': {
    call: (token) =>
      reportPATCH(
        new Request('http://localhost/api/admin/reports/report-001', {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ status: 'RESOLVED' }),
        }),
        { params: Promise.resolve({ id: 'report-001' }) },
      ),
    admin: 200,
  },
  // The admin reads the warnings of a client (none). For the two others, the user of the path does not
  // exist in the fake database: 404 and nothing is written.
  'GET /api/admin/users/[id]/warnings': {
    call: (token) =>
      warningsGET(
        new Request('http://localhost/api/admin/users/client-1/warnings', {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
        { params: Promise.resolve({ id: 'client-1' }) },
      ),
    admin: 200,
  },
  'POST /api/admin/users/[id]/warnings': {
    call: (token) =>
      warningsPOST(
        new Request('http://localhost/api/admin/users/user-001/warnings', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ reportId: 'report-001', reason: 'NO_SHOW' }),
        }),
        { params: Promise.resolve({ id: 'user-001' }) },
      ),
    admin: 404,
  },
  // The booking has no such report in the fake database: 404, and nothing is logged.
  'GET /api/admin/bookings/[id]/evidence': {
    call: (token) =>
      evidenceGET(
        new Request(
          'http://localhost/api/admin/bookings/booking-001/evidence?reportId=report-001',
          {
            headers: token ? { Authorization: `Bearer ${token}` } : {},
          },
        ),
        { params: Promise.resolve({ id: 'booking-001' }) },
      ),
    admin: 404,
  },
  // No action: the fake report is closed as REJECTED and both people are told.
  'POST /api/admin/reports/[id]/decision': {
    call: (token) =>
      decisionPOST(
        new Request('http://localhost/api/admin/reports/report-001/decision', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ outcome: 'NO_ACTION', reason: 'Not enough proof' }),
        }),
        { params: Promise.resolve({ id: 'report-001' }) },
      ),
    admin: 200,
  },
  'DELETE /api/admin/users/[id]/suspension': {
    call: (token) =>
      suspensionDELETE(
        new Request('http://localhost/api/admin/users/user-001/suspension', {
          method: 'DELETE',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        }),
        { params: Promise.resolve({ id: 'user-001' }) },
      ),
    admin: 404,
  },
};

// ---------- The callers and what each of them must get ----------

const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };
const FORBIDDEN = { error: { code: 'FORBIDDEN', message: "You don't have access to this." } };

async function signedWith(secret: string, userId: string, role: string, expiresIn: string) {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret));
}

type Caller = { name: string; token: () => Promise<string | undefined>; status: number | 'admin' };

const CALLERS: Caller[] = [
  { name: 'nobody (no token)', token: async () => undefined, status: 401 },
  { name: 'a garbage token', token: async () => 'garbage', status: 401 },
  {
    name: 'a token that expired',
    token: () => signedWith(SECRET, 'admin-1', 'ADMIN', '-1h'),
    status: 401,
  },
  {
    name: 'a token signed with another secret',
    token: () => signedWith(OTHER_SECRET, 'admin-1', 'ADMIN', '7d'),
    status: 401,
  },
  {
    name: 'an admin that was deleted',
    token: () => signToken({ userId: 'deleted-admin', role: 'ADMIN' }),
    status: 401,
  },
  {
    name: 'a suspended provider',
    token: () => signToken({ userId: 'provider-suspended', role: 'PROVIDER' }),
    status: 401,
  },
  { name: 'a client', token: () => signToken({ userId: 'client-1', role: 'CLIENT' }), status: 403 },
  {
    name: 'an approved provider',
    token: () => signToken({ userId: 'provider-approved', role: 'PROVIDER' }),
    status: 403,
  },
  {
    name: 'a pending provider',
    token: () => signToken({ userId: 'provider-pending', role: 'PROVIDER' }),
    status: 403,
  },
  {
    name: 'a former admin (the token says ADMIN, the database says CLIENT)',
    token: () => signToken({ userId: 'demoted-admin', role: 'ADMIN' }),
    status: 403,
  },
  {
    name: 'a client who writes ADMIN in their token',
    token: () => signToken({ userId: 'client-1', role: 'ADMIN' }),
    status: 403,
  },
  {
    name: 'an admin',
    token: () => signToken({ userId: 'admin-1', role: 'ADMIN' }),
    status: 'admin',
  },
];

// ---------- The tests ----------

describe('the routes of app/api/admin/ and the table of permissions', () => {
  const found = routesOfTheFiles(ADMIN_FOLDER);

  it('finds the admin routes in the files', () => {
    expect(found).toContain('GET /api/admin/stats');
    expect(found.length).toBeGreaterThanOrEqual(3);
  });

  it('has a line in the table for EVERY admin route and method (a new route must be added here)', () => {
    const missing = found.filter((route) => !(route in ROUTES));

    expect(missing).toEqual([]);
  });

  it('has no line for a route that does not exist any more', () => {
    const stale = Object.keys(ROUTES).filter((route) => !found.includes(route));

    expect(stale).toEqual([]);
  });
});

describe.each(Object.entries(ROUTES))('%s', (_route, route) => {
  it.each(CALLERS)('answers $status to $name', async (caller) => {
    const response = await route.call(await caller.token());
    const expected = caller.status === 'admin' ? route.admin : caller.status;

    expect(response.status).toBe(expected);
    expect(response.headers.get('cache-control')).toBe('no-store');
    if (expected === 401) {
      expect(response.headers.get('www-authenticate')).toBe('Bearer');
      expect(await response.json()).toEqual(UNAUTHENTICATED);
    } else if (expected === 403) {
      expect(response.headers.get('www-authenticate')).toBeNull();
      expect(await response.json()).toEqual(FORBIDDEN);
    } else {
      expect(response.headers.get('content-type')).toMatch(/application\/json/);
    }
  });

  it.each(CALLERS.filter((caller) => caller.status !== 'admin'))(
    'reads and writes no data for $name',
    async (caller) => {
      await route.call(await caller.token());

      // Only the guard looked at a user; no count, list, update or lookup of admin data happened.
      expect(dataCalls()).toBe(0);
    },
  );

  it('does the work for an admin (the data is read or changed)', async () => {
    const admin = CALLERS.find((caller) => caller.status === 'admin')!;

    await route.call(await admin.token());

    expect(dataCalls()).toBeGreaterThan(0);
  });

  it('reads the role in the database at each request: an admin who is demoted loses the access at once', async () => {
    const token = await signToken({ userId: 'admin-1', role: 'ADMIN' });
    expect((await route.call(token)).status).toBe(route.admin);

    db.users[0].role = 'CLIENT';
    expect((await route.call(token)).status).toBe(403);

    db.users[0].role = 'ADMIN';
    expect((await route.call(token)).status).toBe(route.admin);
  });
});
