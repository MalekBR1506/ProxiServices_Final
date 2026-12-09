import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import * as routeModule from '@/app/api/auth/me/route';
import { GET } from '@/app/api/auth/me/route';
import { POST as login } from '@/app/api/auth/login/route';
import { hashPassword } from '@/lib/auth/password';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake with one method, findUnique.
const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique } } }));

const SECRET = 'test-secret-for-me-route-tests-0123456789abcdef';
const OTHER_SECRET = 'another-secret-for-me-route-tests-0123456789abcdef';
const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

let rows: Record<string, unknown>[];

// Behaves like Prisma: finds the row by email or id and returns only the fields asked for by `select`.
beforeEach(async () => {
  vi.stubEnv('JWT_SECRET', SECRET);
  const passwordHash = await hashPassword('Demo1234');
  rows = [
    {
      id: 'user-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      passwordHash,
      role: 'CLIENT',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      emailVerifiedAt: new Date('2026-12-02T08:00:00Z'),
      updatedAt: new Date('2026-12-01T10:00:00Z'),
    },
  ];
  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = rows.find((candidate) =>
      where.id !== undefined ? candidate.id === where.id : candidate.email === where.email,
    );
    if (!row) return null;
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function me(authorization?: string): Promise<Response> {
  return GET(
    new Request('http://localhost/api/auth/me', {
      headers: authorization === undefined ? {} : { Authorization: authorization },
    }),
  );
}

async function expectUnauthenticated(response: Response) {
  expect(response.status).toBe(401);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('www-authenticate')).toBe('Bearer');
  expect(await response.json()).toEqual(UNAUTHENTICATED);
}

async function tokenWith(secret: string, claims: { sub?: string; role?: string }, exp = '7d') {
  const jwt = new SignJWT({ role: claims.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(exp);
  if (claims.sub !== undefined) jwt.setSubject(claims.sub);
  return jwt.sign(new TextEncoder().encode(secret));
}

describe('GET /api/auth/me: 200', () => {
  it('answers with the safe fields of the user and emailVerified, never the hash', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });

    const response = await me(`Bearer ${token}`);
    const text = await response.text();
    const body = JSON.parse(text);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(body)).toEqual(['user']);
    expect(body.user).toEqual({
      id: 'user-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: '2026-12-01T10:00:00.000Z',
      emailVerified: true,
    });
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain('emailVerifiedAt');
    expect(text).not.toContain('updatedAt');
  });

  it('looks the user up by the id of the token and never selects the hash', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });

    await me(`Bearer ${token}`);

    expect(findUnique).toHaveBeenCalledTimes(1);
    const args = findUnique.mock.calls[0][0];
    expect(args.where).toEqual({ id: 'user-1' });
    expect(args.select.passwordHash).toBeUndefined();
  });

  it('accepts the scheme in lower case', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });

    expect((await me(`bearer ${token}`)).status).toBe(200);
  });

  it('gives the role of the database, not the one written in the token', async () => {
    const token = await signToken({ userId: 'user-1', role: 'PROVIDER' });

    const body = await (await me(`Bearer ${token}`)).json();

    expect(body.user.role).toBe('CLIENT');
  });

  it('answers for an admin, with the safe fields', async () => {
    rows.push({
      id: 'admin-1',
      name: 'Admin ProxiService',
      email: 'admin@proxiservice.tn',
      phone: '+21620123456',
      passwordHash: 'must-not-leave-the-server',
      role: 'ADMIN',
      createdAt: new Date('2026-12-04T10:00:00Z'),
      emailVerifiedAt: new Date('2026-12-04T10:00:00Z'),
      updatedAt: new Date('2026-12-04T10:00:00Z'),
    });
    const token = await signToken({ userId: 'admin-1', role: 'ADMIN' });

    const response = await me(`Bearer ${token}`);
    const text = await response.text();

    expect(response.status).toBe(200);
    expect(JSON.parse(text).user).toEqual({
      id: 'admin-1',
      name: 'Admin ProxiService',
      email: 'admin@proxiservice.tn',
      phone: '+21620123456',
      role: 'ADMIN',
      createdAt: '2026-12-04T10:00:00.000Z',
      emailVerified: true,
    });
    expect(text).not.toContain('must-not-leave-the-server');
  });

  it('works end to end with the token given by the login route', async () => {
    const loggedIn = await login(
      new Request('http://localhost/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'client@proxiservice.tn', password: 'Demo1234' }),
      }),
    );
    const { token, user } = await loggedIn.json();

    const response = await me(`Bearer ${token}`);

    expect(response.status).toBe(200);
    expect((await response.json()).user).toEqual(user);
  });
});

describe('GET /api/auth/me: 401 UNAUTHENTICATED', () => {
  it('without an Authorization header', async () => {
    await expectUnauthenticated(await me());
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ['another scheme (Basic)', 'Basic dXNlcjpwYXNz'],
    ['an empty token', 'Bearer '],
    ['only the scheme', 'Bearer'],
    ['a garbage token', 'Bearer not-a-jwt'],
  ])('with %s, without touching the database', async (_label, header) => {
    await expectUnauthenticated(await me(header));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('with a tampered token', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });
    const [header, payload, signature] = token.split('.');
    const forged = Buffer.from(
      JSON.stringify({
        ...JSON.parse(Buffer.from(payload, 'base64url').toString()),
        sub: 'user-2',
      }),
    ).toString('base64url');

    await expectUnauthenticated(await me(`Bearer ${header}.${forged}.${signature}`));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('with an expired token', async () => {
    const token = await tokenWith(SECRET, { sub: 'user-1', role: 'CLIENT' }, '-1h');

    await expectUnauthenticated(await me(`Bearer ${token}`));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('with a token signed with another secret', async () => {
    const token = await tokenWith(OTHER_SECRET, { sub: 'user-1', role: 'CLIENT' });

    await expectUnauthenticated(await me(`Bearer ${token}`));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('with a token that carries an unknown role', async () => {
    const token = await tokenWith(SECRET, { sub: 'user-1', role: 'SUPERUSER' });

    await expectUnauthenticated(await me(`Bearer ${token}`));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('with a valid token of a provider that an admin suspended (the app then signs them out)', async () => {
    rows.push({
      id: 'provider-1',
      name: 'Sami Trabelsi',
      email: 'provider@proxiservice.tn',
      phone: '+21698765432',
      passwordHash: 'must-not-leave-the-server',
      role: 'PROVIDER',
      providerProfile: { status: 'SUSPENDED' },
      createdAt: new Date('2026-12-01T10:00:00Z'),
      updatedAt: new Date('2026-12-01T10:00:00Z'),
    });
    const token = await signToken({ userId: 'provider-1', role: 'PROVIDER' });

    await expectUnauthenticated(await me(`Bearer ${token}`));
  });

  it('with a valid token of a user who no longer exists', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });
    rows = [];

    await expectUnauthenticated(await me(`Bearer ${token}`));
  });

  it('gives exactly the same answer for every kind of failure', async () => {
    const valid = await signToken({ userId: 'user-1', role: 'CLIENT' });
    const expired = await tokenWith(SECRET, { sub: 'user-1', role: 'CLIENT' }, '-1h');
    const answers = [];
    for (const header of [undefined, 'Bearer nope', `Bearer ${expired}`, `Bearer ${valid}x`]) {
      const response = await me(header);
      answers.push([response.status, await response.text(), [...response.headers].sort()]);
    }

    for (const answer of answers) expect(answer).toEqual(answers[0]);
  });
});

describe('GET /api/auth/me: server configuration and shape', () => {
  it('rejects when JWT_SECRET is missing and a token is sent (a server problem, not a 401)', async () => {
    const token = await signToken({ userId: 'user-1', role: 'CLIENT' });
    vi.stubEnv('JWT_SECRET', '');

    await expect(me(`Bearer ${token}`)).rejects.toThrow(/JWT_SECRET is not set/);
  });

  it('still answers 401 without a header when JWT_SECRET is missing', async () => {
    vi.stubEnv('JWT_SECRET', '');

    await expectUnauthenticated(await me());
  });

  it('exports only GET', () => {
    expect(Object.keys(routeModule)).toEqual(['GET']);
  });
});
