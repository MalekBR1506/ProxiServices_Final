import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DELETE, GET, PUT } from '@/app/api/provider/pause/route';
import { signToken } from '@/lib/auth/session';
import { PAUSED_UNTIL_BACK } from '@/lib/providers/pause';

// GET, PUT and DELETE /api/provider/pause. No database: the user (for the guard) and the provider
// profiles are in memory, and the fake really applies the `where` it receives, so the tests check that
// a provider can only ever change their own profile.
type Profile = { id: string; userId: string; pausedUntil: Date | null };
const { userFindUnique, profileFindUnique, profileUpdateMany, db } = vi.hoisted(() => ({
  userFindUnique: vi.fn(),
  profileFindUnique: vi.fn(),
  profileUpdateMany: vi.fn(),
  db: { users: [] as Record<string, unknown>[], profiles: [] as Profile[] },
}));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique: userFindUnique },
    providerProfile: { findUnique: profileFindUnique, updateMany: profileUpdateMany },
  },
}));

const SECRET = 'test-secret-for-provider-pause-tests-0123456789abcdef';
const NOW = new Date('2026-12-22T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'provider-user-1', name: 'Sami', phone: '+21620000002', role: 'PROVIDER' },
    { id: 'provider-user-2', name: 'Nadia', phone: '+21620000004', role: 'PROVIDER' },
    { id: 'provider-no-profile', name: 'Karim', phone: '+21620000006', role: 'PROVIDER' },
    { id: 'client-1', name: 'Leila', phone: '+21620000001', role: 'CLIENT' },
    { id: 'admin-1', name: 'Admin', phone: '+21620000005', role: 'ADMIN' },
  ];
  db.profiles = [
    { id: 'profile-1', userId: 'provider-user-1', pausedUntil: null },
    { id: 'profile-2', userId: 'provider-user-2', pausedUntil: null },
  ];
  userFindUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((user) => user.id === where.id);
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
  profileFindUnique.mockReset().mockImplementation(async ({ where }) => {
    const row = db.profiles.find((profile) => profile.userId === where.userId);
    return row ? { pausedUntil: row.pausedUntil } : null;
  });
  profileUpdateMany.mockReset().mockImplementation(async ({ where, data }) => {
    const rows = db.profiles.filter((profile) => profile.userId === where.userId);
    for (const row of rows) Object.assign(row, data);
    return { count: rows.length };
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

const token = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });

async function call(
  handler: (request: Request) => Promise<Response>,
  method: string,
  auth: string | undefined,
  body?: unknown,
) {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (auth !== undefined) headers.Authorization = `Bearer ${auth}`;
  const response = await handler(
    new Request('http://localhost/api/provider/pause', {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

const profile = (id: string) => db.profiles.find((row) => row.id === id)!;

describe('only the provider himself can pause or resume', () => {
  it('answers 401 without a token, and changes nothing', async () => {
    expect((await call(PUT, 'PUT', undefined, { until: null })).status).toBe(401);
    expect((await call(DELETE, 'DELETE', undefined)).status).toBe(401);
    expect((await call(GET, 'GET', undefined)).status).toBe(401);
    expect(profileUpdateMany).not.toHaveBeenCalled();
  });

  it('answers 403 to a client and to an admin, and changes nothing', async () => {
    for (const auth of [await token('client-1', 'CLIENT'), await token('admin-1', 'ADMIN')]) {
      expect((await call(PUT, 'PUT', auth, { until: null })).status).toBe(403);
      expect((await call(DELETE, 'DELETE', auth)).status).toBe(403);
    }
    expect(profileUpdateMany).not.toHaveBeenCalled();
  });

  it('pauses the profile of the caller only, whatever id the body names', async () => {
    const auth = await token('provider-user-1', 'PROVIDER');
    const answer = await call(PUT, 'PUT', auth, {
      until: '2026-12-25T00:00:00.000Z',
      providerId: 'profile-2',
      userId: 'provider-user-2',
    });

    expect(answer).toEqual({
      status: 200,
      body: { pause: { paused: true, until: '2026-12-25T00:00:00.000Z' } },
    });
    expect(profile('profile-1').pausedUntil).toEqual(new Date('2026-12-25T00:00:00.000Z'));
    expect(profile('profile-2').pausedUntil).toBeNull();
    expect(profileUpdateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'provider-user-1' } }),
    );
  });

  it('lets a provider come back, and not end the pause of another one', async () => {
    profile('profile-1').pausedUntil = PAUSED_UNTIL_BACK;
    profile('profile-2').pausedUntil = PAUSED_UNTIL_BACK;

    const answer = await call(DELETE, 'DELETE', await token('provider-user-1', 'PROVIDER'));

    expect(answer).toEqual({ status: 200, body: { pause: { paused: false, until: null } } });
    expect(profile('profile-1').pausedUntil).toBeNull();
    expect(profile('profile-2').pausedUntil).toEqual(PAUSED_UNTIL_BACK);
  });

  it('answers 404 to a provider account without a profile', async () => {
    const auth = await token('provider-no-profile', 'PROVIDER');
    expect((await call(PUT, 'PUT', auth, {})).status).toBe(404);
    expect((await call(GET, 'GET', auth)).status).toBe(404);
  });
});

describe('PUT /api/provider/pause', () => {
  it('pauses "until I come back" without an end date', async () => {
    const answer = await call(PUT, 'PUT', await token('provider-user-1', 'PROVIDER'), {});

    expect(answer.body).toEqual({ pause: { paused: true, until: null } });
    expect(profile('profile-1').pausedUntil).toEqual(PAUSED_UNTIL_BACK);
  });

  it('answers 400 VALIDATION_ERROR for an end date in the past', async () => {
    const answer = await call(PUT, 'PUT', await token('provider-user-1', 'PROVIDER'), {
      until: '2026-12-21T00:00:00.000Z',
    });

    expect(answer.status).toBe(400);
    expect(answer.body.error.code).toBe('VALIDATION_ERROR');
    expect(answer.body.error.fields).toHaveProperty('until');
    expect(profileUpdateMany).not.toHaveBeenCalled();
  });
});

describe('GET /api/provider/pause', () => {
  it('says "available" once the end date has passed', async () => {
    profile('profile-1').pausedUntil = new Date('2026-12-22T09:00:00.000Z');

    const answer = await call(GET, 'GET', await token('provider-user-1', 'PROVIDER'));

    expect(answer).toEqual({ status: 200, body: { pause: { paused: false, until: null } } });
  });
});
