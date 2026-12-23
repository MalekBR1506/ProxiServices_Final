import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/auth/refresh/route';
import { refreshLimiter } from '@/lib/auth/refresh-limit';
import { shouldRenew, signToken, verifyToken, verifyTokenWithAge } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake with one method, findUnique.
const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique } } }));

const SECRET = 'test-secret-for-refresh-route-tests-0123456789abcdef';
const DAY = 24 * 60 * 60;
const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

let row: Record<string, unknown> | null;

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  row = {
    id: 'user-1',
    name: 'Amine Gharbi',
    email: 'client@proxiservice.tn',
    phone: '+21622123456',
    role: 'CLIENT',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    deletedAt: null,
    providerProfile: null,
  };
  refreshLimiter.reset();
  findUnique.mockReset().mockImplementation(async () => row);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

// A token signed `ageSeconds` ago, valid for `lifeSeconds` from then.
function tokenOfAge(ageSeconds: number, lifeSeconds = 30 * DAY, role = 'CLIENT') {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ role })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject('user-1')
    .setIssuedAt(now - ageSeconds)
    .setExpirationTime(now - ageSeconds + lifeSeconds)
    .sign(new TextEncoder().encode(SECRET));
}

function refresh(token?: string): Promise<Response> {
  return POST(
    new Request('http://localhost/api/auth/refresh', {
      method: 'POST',
      headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
    }),
  );
}

describe('shouldRenew', () => {
  it('renews from exactly 1 day, not before', () => {
    const now = new Date('2026-12-10T10:00:00Z');
    const at = Math.floor(now.getTime() / 1000);

    expect(shouldRenew(at - DAY + 1, now)).toBe(false);
    expect(shouldRenew(at - DAY, now)).toBe(true);
    expect(shouldRenew(at - 20 * DAY, now)).toBe(true);
  });
});

describe('verifyTokenWithAge', () => {
  it('gives the issue date with the session, and null for a bad token', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });

    const read = await verifyTokenWithAge(token);

    expect(read).toMatchObject({ userId: 'user-1', role: 'CLIENT' });
    expect(Math.abs((read?.issuedAt ?? 0) - Math.floor(Date.now() / 1000))).toBeLessThanOrEqual(2);
    expect(await verifyTokenWithAge('garbage')).toBeNull();
  });
});

describe('POST /api/auth/refresh', () => {
  it('gives a new token of 30 days for a token older than 1 day, and the same user', async () => {
    const old = await tokenOfAge(2 * DAY);

    const response = await refresh(old);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.renewed).toBe(true);
    expect(body.token).not.toBe(old);
    expect(body.user).toEqual({
      id: 'user-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: '2026-12-01T10:00:00.000Z',
    });
    expect(await verifyToken(body.token)).toEqual({ userId: 'user-1', role: 'CLIENT' });
    const payload = JSON.parse(Buffer.from(body.token.split('.')[1], 'base64url').toString());
    expect(payload.exp - payload.iat).toBe(30 * DAY);
  });

  it('gives the same token back when it is younger than 1 day', async () => {
    const young = await tokenOfAge(60);

    const body = await (await refresh(young)).json();

    expect(body.renewed).toBe(false);
    expect(body.token).toBe(young);
  });

  it('keeps a user logged in who comes back after 29 days, and refuses after 30 days without use', async () => {
    const within = await tokenOfAge(29 * DAY);
    const expired = await tokenOfAge(31 * DAY);

    expect((await refresh(within)).status).toBe(200);
    expect((await refresh(expired)).status).toBe(401);
  });

  it('takes the role of the database, not the one of the old token', async () => {
    row = { ...row, role: 'PROVIDER' };

    const body = await (await refresh(await tokenOfAge(3 * DAY, 30 * DAY, 'CLIENT'))).json();

    expect(body.user.role).toBe('PROVIDER');
    expect(await verifyToken(body.token)).toEqual({ userId: 'user-1', role: 'PROVIDER' });
  });

  it.each([
    ['no token', undefined],
    ['a garbage token', 'garbage'],
  ])('answers 401 for %s', async (_name, token) => {
    const response = await refresh(token);

    expect(response.status).toBe(401);
    expect(response.headers.get('www-authenticate')).toBe('Bearer');
    expect(await response.json()).toEqual(UNAUTHENTICATED);
  });

  it('answers 401 for a user that does not exist any more, a deleted account or a suspended provider', async () => {
    const old = await tokenOfAge(5 * DAY);

    row = null;
    expect((await refresh(old)).status).toBe(401);
    row = { id: 'user-1', role: 'CLIENT', deletedAt: new Date(), providerProfile: null };
    expect((await refresh(old)).status).toBe(401);
    row = {
      id: 'user-1',
      role: 'PROVIDER',
      deletedAt: null,
      providerProfile: { status: 'SUSPENDED' },
    };
    expect((await refresh(old)).status).toBe(401);
  });

  it('refuses a token signed with another secret and one with an unknown role', async () => {
    const other = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-1')
      .setIssuedAt()
      .setExpirationTime('30d')
      .sign(new TextEncoder().encode('another-secret-for-refresh-tests-0123456789abcdef'));
    const unknownRole = await tokenOfAge(2 * DAY, 30 * DAY, 'OWNER');

    expect((await refresh(other)).status).toBe(401);
    expect((await refresh(unknownRole)).status).toBe(401);
  });
});

describe('POST /api/auth/refresh limit', () => {
  it('answers 429 with Retry-After after 20 calls in an hour for the same account', async () => {
    const token = await tokenOfAge(60);

    for (let call = 0; call < 20; call += 1) {
      expect((await refresh(token)).status).toBe(200);
    }
    const response = await refresh(token);

    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe('RATE_LIMITED');
    expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
    expect(Number(response.headers.get('retry-after'))).toBeLessThanOrEqual(3600);
  });

  it('counts each account on its own', async () => {
    const token = await tokenOfAge(60);
    for (let call = 0; call < 20; call += 1) await refresh(token);
    expect((await refresh(token)).status).toBe(429);

    row = { ...row, id: 'user-2' }; // the guard reads the account from the database
    expect((await refresh(token)).status).toBe(200);
  });

  it('does not count a call that the guard refuses', async () => {
    for (let call = 0; call < 25; call += 1) expect((await refresh('garbage')).status).toBe(401);

    expect((await refresh(await tokenOfAge(60))).status).toBe(200);
  });

  it('lets the account use the route again when the hour has passed', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
    const token = await tokenOfAge(60);
    for (let call = 0; call < 20; call += 1) await refresh(token);
    expect((await refresh(token)).status).toBe(429);

    vi.setSystemTime(new Date('2026-12-10T11:00:01Z'));

    expect((await refresh(await tokenOfAge(60))).status).toBe(200);
  });
});
