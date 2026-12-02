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
function fakeFindUnique(rows: (typeof row)[]) {
  findUnique.mockImplementation(
    async ({ where, select }: { where: { id: string }; select: Record<string, boolean> }) => {
      const found = rows.find((candidate) => candidate.id === where.id);
      if (!found) return null;
      return Object.fromEntries(
        Object.entries(select)
          .filter(([, picked]) => picked)
          .map(([key]) => [key, found[key as keyof typeof found]]),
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
    expect(where).toEqual({ id: 'user-123' });
    expect(select).not.toHaveProperty('passwordHash');
    expect(Object.keys(select).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
      'phone',
      'role',
    ]);
    expect(Object.values(select).every((picked) => picked === true)).toBe(true);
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
