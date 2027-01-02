import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/account/badges/route';
import type { Role } from '@/app/generated/prisma/client';
import { signToken } from '@/lib/auth/session';

// GET /api/account/badges ("Mes badges"). No database: the guard reads a fake user table, the facts of
// the badges come from a fake of lib/badges/batch.ts, and the real rules (lib/badges/rules.ts) turn
// them into badges and progress.

type Row = Record<string, unknown>;
const { db, loadProviderFacts, loadClientFacts } = vi.hoisted(() => ({
  db: { users: [] as Row[], profiles: [] as Row[] },
  loadProviderFacts: vi.fn(),
  loadClientFacts: vi.fn(),
}));

vi.mock('@/lib/prisma', () => {
  const pick = (row: Row | undefined, select: Row) =>
    row ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null])) : null;
  return {
    prisma: {
      user: {
        findUnique: async ({ where, select }: { where: Row; select: Row }) =>
          pick(
            db.users.find((user) => user.id === where.id),
            select,
          ),
      },
      providerProfile: {
        findUnique: async ({ where, select }: { where: Row; select: Row }) =>
          pick(
            db.profiles.find((profile) => profile.userId === where.userId),
            select,
          ),
      },
    },
  };
});
vi.mock('@/lib/badges/batch', () => ({ loadProviderFacts, loadClientFacts }));

const SECRET = 'test-secret-for-account-badges-tests-0123456789abcdef';
const NOW = Date.now();
const MINUTE = 60 * 1000;

function user(id: string, role: string): Row {
  return { id, role, name: id, email: `${id}@test.tn`, deletedAt: null, createdAt: new Date() };
}

// A request sent one day ago and accepted `minutes` later.
function accepted(minutes: number) {
  const createdAt = new Date(NOW - 24 * 60 * MINUTE);
  return {
    createdAt,
    status: 'COMPLETED',
    acceptedAt: new Date(createdAt.getTime() + minutes * MINUTE),
    updatedAt: createdAt,
  };
}

async function get(userId?: string, role: Role = 'CLIENT') {
  const headers = new Headers();
  if (userId) headers.set('Authorization', `Bearer ${await signToken({ userId, role })}`);
  return GET(new Request('http://localhost/api/account/badges', { headers }));
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    user('client-1', 'CLIENT'),
    user('provider-user-1', 'PROVIDER'),
    user('provider-user-2', 'PROVIDER'),
    user('admin-1', 'ADMIN'),
  ];
  db.profiles = [{ id: 'profile-1', userId: 'provider-user-1' }];
  loadProviderFacts.mockReset();
  loadClientFacts.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/account/badges', () => {
  it('answers 401 without a token', async () => {
    expect((await get()).status).toBe(401);
  });

  it('answers 403 to an admin: an admin has no badges', async () => {
    expect((await get('admin-1', 'ADMIN')).status).toBe(403);
  });

  it('gives a client their badges and progress, read for their own id only', async () => {
    loadClientFacts.mockResolvedValue(
      new Map([
        [
          'client-1',
          {
            createdAt: new Date('2026-02-01T10:00:00Z'),
            reviewsWritten: 10,
            completedBookings: 6,
            mostWithOneProvider: 4,
            cancellations: [],
            noShowReports: [],
          },
        ],
      ]),
    );

    const response = await get('client-1');

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({
      role: 'CLIENT',
      badges: [
        { id: 'RELIABLE_CLIENT' },
        { id: 'HELPFUL_REVIEWS' },
        { id: 'MEMBER_SINCE', year: 2026 },
      ],
      progress: { reviewsWritten: 10, completedBookings: 6, mostWithOneProvider: 4 },
    });
    expect(loadClientFacts.mock.calls[0][0]).toEqual(['client-1']);
  });

  it('gives a provider their badges, and no percentage below 5 answered requests', async () => {
    loadProviderFacts.mockResolvedValue(
      new Map([
        [
          'profile-1',
          {
            status: 'APPROVED',
            ratingAvg: 4.6,
            ratingCount: 3,
            totalRequests: 3,
            completedJobs: 3,
            recentRequests: [accepted(5), accepted(8), accepted(12)],
          },
        ],
      ]),
    );

    const response = await get('provider-user-1', 'PROVIDER');

    expect(await response.json()).toEqual({
      role: 'PROVIDER',
      badges: [{ id: 'VERIFIED' }, { id: 'NEW' }],
      progress: {
        answeredRequests: 3,
        acceptanceRate: null,
        medianAnswerMinutes: null,
        ratingAvg: 4.6,
        ratingCount: 3,
        completedJobs: 3,
        totalRequests: 3,
      },
    });
    expect(loadProviderFacts.mock.calls[0][0]).toEqual(['profile-1']);
  });

  it('gives the percentage and the median from 5 answered requests', async () => {
    loadProviderFacts.mockResolvedValue(
      new Map([
        [
          'profile-1',
          {
            status: 'APPROVED',
            ratingAvg: 4.9,
            ratingCount: 12,
            totalRequests: 5,
            completedJobs: 5,
            recentRequests: [accepted(5), accepted(8), accepted(12), accepted(20), accepted(90)],
          },
        ],
      ]),
    );

    const body = await (await get('provider-user-1', 'PROVIDER')).json();

    expect(body.badges.map((badge: { id: string }) => badge.id)).toEqual([
      'VERIFIED',
      'TOP_RATED',
      'FAST_REPLY',
      'RELIABLE',
    ]);
    expect(body.progress).toMatchObject({
      answeredRequests: 5,
      acceptanceRate: 100,
      medianAnswerMinutes: 12,
    });
  });

  it('answers 404 to a provider account without a profile', async () => {
    const response = await get('provider-user-2', 'PROVIDER');

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(loadProviderFacts).not.toHaveBeenCalled();
  });
});
