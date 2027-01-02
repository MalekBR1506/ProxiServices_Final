import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getCurrentUser } from '../../lib/auth/current-user';
import { signToken } from '../../lib/auth/session';

// No database: the Prisma module is replaced by a fake with one method, findUnique.
const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('../../lib/prisma', () => ({ prisma: { user: { findUnique } } }));

const SECRET = 'test-secret-for-current-user-tests-0123456789abcdef';

// What the users table holds, passwordHash included.
const row = {
  id: 'user-123',
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  passwordHash: '$2a$10$' + 'x'.repeat(53),
  role: 'CLIENT',
  createdAt: new Date('2026-12-01T10:00:00Z'),
  updatedAt: new Date('2026-12-01T10:00:00Z'),
};

// Behaves like Prisma: returns only the selected fields of the row it finds for `where.id`.
function fakeFindUnique(rows: Record<string, unknown>[]) {
  findUnique.mockImplementation(
    async ({ where, select }: { where: { id: string }; select: Record<string, unknown> }) => {
      const found = rows.find((candidate) => candidate.id === where.id);
      if (!found) return null;
      return Object.fromEntries(
        Object.entries(select)
          .filter(([, picked]) => picked)
          // A user without a provider profile has `providerProfile: null`, like in Prisma.
          .map(([key]) => [key, found[key] ?? null]),
      );
    },
  );
}

function requestWith(authorization?: string): Request {
  return new Request('http://localhost/api/me', {
    headers: authorization === undefined ? {} : { Authorization: authorization },
  });
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  findUnique.mockReset();
  fakeFindUnique([row]);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getCurrentUser', () => {
  it('returns the user for a valid token, without passwordHash', async () => {
    const token = await signToken({ userId: 'user-123', role: 'CLIENT' });

    const user = await getCurrentUser(requestWith(`Bearer ${token}`));

    expect(user).toEqual({
      id: 'user-123',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: new Date('2026-12-01T10:00:00Z'),
    });
    expect(user).not.toHaveProperty('passwordHash');
    expect(user).not.toHaveProperty('updatedAt');
  });

  it('asks the database for the user of the token, selecting only safe fields', async () => {
    const token = await signToken({ userId: 'user-123', role: 'CLIENT' });

    await getCurrentUser(requestWith(`Bearer ${token}`));

    expect(findUnique).toHaveBeenCalledTimes(1);
    const { where, select } = findUnique.mock.calls[0][0];
    const { providerProfile, deletedAt, suspendedUntil, suspendedIndefinitely, ...userFields } =
      select;
    expect(where).toEqual({ id: 'user-123' });
    expect(select).not.toHaveProperty('passwordHash');
    expect(Object.keys(userFields).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
      'phone',
      'role',
    ]);
    expect(Object.values(userFields).every((picked) => picked === true)).toBe(true);
    // Besides the user, only the deletion date (to refuse a deleted account) and the status of the
    // provider profile (to refuse suspended providers) are read.
    expect(deletedAt).toBe(true);
    // And the two suspension fields of a warning (lib/admin/warnings.ts), to refuse a suspended user.
    expect(suspendedUntil).toBe(true);
    expect(suspendedIndefinitely).toBe(true);
    expect(providerProfile).toEqual({ select: { status: true } });
  });

  it('gives the role from the database, not the one written in the token', async () => {
    const token = await signToken({ userId: 'user-123', role: 'PROVIDER' });

    const user = await getCurrentUser(requestWith(`Bearer ${token}`));

    expect(user?.role).toBe('CLIENT');
  });

  it('accepts the scheme in lowercase', async () => {
    const token = await signToken({ userId: 'user-123', role: 'CLIENT' });

    expect((await getCurrentUser(requestWith(`bearer ${token}`)))?.id).toBe('user-123');
  });

  it('returns null without calling the database when there is no Authorization header', async () => {
    expect(await getCurrentUser(requestWith())).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each([
    ['another scheme', 'Basic dXNlcjpwYXNz'],
    ['an empty token', 'Bearer '],
    ['a token with spaces inside', 'Bearer abc def'],
  ])('returns null without calling the database for %s', async (_name, value) => {
    expect(await getCurrentUser(requestWith(value))).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('returns null without calling the database for a garbage token', async () => {
    expect(await getCurrentUser(requestWith('Bearer not.a.token'))).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('returns null without calling the database for a tampered token', async () => {
    const [header, payload, signature] = (
      await signToken({ userId: 'user-123', role: 'CLIENT' })
    ).split('.');
    const index = Math.floor(payload.length / 2);
    const tamperedPayload =
      payload.slice(0, index) + (payload[index] === 'A' ? 'B' : 'A') + payload.slice(index + 1);

    expect(
      await getCurrentUser(requestWith(`Bearer ${[header, tamperedPayload, signature].join('.')}`)),
    ).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('returns null without calling the database for an expired token', async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const token = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-123')
      .setIssuedAt(past - 3600)
      .setExpirationTime(past)
      .sign(new TextEncoder().encode(SECRET));

    expect(await getCurrentUser(requestWith(`Bearer ${token}`))).toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('returns null for a valid token whose user was deleted', async () => {
    const token = await signToken({ userId: 'deleted-user', role: 'CLIENT' });

    expect(await getCurrentUser(requestWith(`Bearer ${token}`))).toBeNull();
    expect(findUnique).toHaveBeenCalledTimes(1);
  });
});

describe('getCurrentUser: providers and their status', () => {
  const provider = {
    ...row,
    id: 'provider-1',
    email: 'provider@proxiservice.tn',
    role: 'PROVIDER',
  };

  async function userWithStatus(status: string | null) {
    fakeFindUnique([{ ...provider, providerProfile: status ? { status } : null }]);
    const token = await signToken({ userId: 'provider-1', role: 'PROVIDER' });
    return getCurrentUser(requestWith(`Bearer ${token}`));
  }

  it.each(['APPROVED', 'PENDING'])(
    'returns a %s provider (a pending one can finish their profile)',
    async (status) => {
      const user = await userWithStatus(status);

      expect(user?.id).toBe('provider-1');
      expect(user?.role).toBe('PROVIDER');
    },
  );

  it('returns null for a SUSPENDED provider: the token they hold stops working at once', async () => {
    expect(await userWithStatus('SUSPENDED')).toBeNull();
  });

  it('returns a provider without a profile, and a client, whatever their (absent) status', async () => {
    expect((await userWithStatus(null))?.id).toBe('provider-1');
    fakeFindUnique([row]);
    const token = await signToken({ userId: 'user-123', role: 'CLIENT' });
    expect((await getCurrentUser(requestWith(`Bearer ${token}`)))?.id).toBe('user-123');
  });

  it('never returns the provider profile: only the six safe fields, even for a provider', async () => {
    const user = await userWithStatus('APPROVED');

    expect(Object.keys(user ?? {}).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
      'phone',
      'role',
    ]);
    expect(user).not.toHaveProperty('providerProfile');
  });

  it('refuses the token again when the admin suspends the provider after the first request', async () => {
    const token = await signToken({ userId: 'provider-1', role: 'PROVIDER' });
    const request = () => getCurrentUser(requestWith(`Bearer ${token}`));
    fakeFindUnique([{ ...provider, providerProfile: { status: 'APPROVED' } }]);
    expect(await request()).not.toBeNull();

    fakeFindUnique([{ ...provider, providerProfile: { status: 'SUSPENDED' } }]);
    expect(await request()).toBeNull();

    fakeFindUnique([{ ...provider, providerProfile: { status: 'APPROVED' } }]); // reinstated
    expect(await request()).not.toBeNull();
  });
});
