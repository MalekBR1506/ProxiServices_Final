import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { requireRole, requireUser } from '@/lib/auth/guards';
import { forbidden } from '@/lib/auth/responses';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake with one method, findUnique.
const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique } } }));

const SECRET = 'test-secret-for-guards-tests-0123456789abcdef-0123';
const FORBIDDEN_BODY = { error: { code: 'FORBIDDEN', message: "You don't have access to this." } };
const UNAUTHENTICATED_BODY = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

let rows: Record<string, unknown>[];

// Behaves like Prisma: finds the row by id and returns only the fields asked for by `select`.
beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  rows = [
    {
      id: 'client-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      passwordHash: 'hash-that-must-never-be-selected',
      role: 'CLIENT',
      createdAt: new Date('2026-12-01T10:00:00Z'),
    },
    {
      id: 'provider-1',
      name: 'Sami Trabelsi',
      email: 'provider@proxiservice.tn',
      phone: '+21698765432',
      passwordHash: 'hash-that-must-never-be-selected',
      role: 'PROVIDER',
      createdAt: new Date('2026-12-01T10:00:00Z'),
    },
    {
      id: 'admin-1',
      name: 'Admin ProxiService',
      email: 'admin@proxiservice.tn',
      phone: '+21620123456',
      passwordHash: 'hash-that-must-never-be-selected',
      role: 'ADMIN',
      createdAt: new Date('2026-12-04T10:00:00Z'),
    },
  ];
  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = rows.find((candidate) => candidate.id === where.id);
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

function requestWith(token?: string): Request {
  return new Request('http://localhost/api/anything', {
    headers: token === undefined ? {} : { Authorization: `Bearer ${token}` },
  });
}

async function clientToken() {
  return signToken({ userId: 'client-1', role: 'CLIENT' });
}
async function providerToken() {
  return signToken({ userId: 'provider-1', role: 'PROVIDER' });
}
async function adminToken() {
  return signToken({ userId: 'admin-1', role: 'ADMIN' });
}

async function expectUnauthenticated(result: unknown) {
  expect(result).toBeInstanceOf(Response);
  const response = result as Response;
  expect(response.status).toBe(401);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('www-authenticate')).toBe('Bearer');
  expect(await response.json()).toEqual(UNAUTHENTICATED_BODY);
}

async function expectForbidden(result: unknown) {
  expect(result).toBeInstanceOf(Response);
  const response = result as Response;
  expect(response.status).toBe(403);
  expect(response.headers.get('cache-control')).toBe('no-store');
  expect(response.headers.get('www-authenticate')).toBeNull();
  expect(response.headers.get('content-type')).toMatch(/application\/json/);
  expect(await response.json()).toEqual(FORBIDDEN_BODY);
}

describe('forbidden()', () => {
  it('is a 403 FORBIDDEN with the contract body, never cached', async () => {
    await expectForbidden(forbidden());
  });
});

describe('requireUser', () => {
  it('returns the user for a valid token, with the six safe fields and never the hash', async () => {
    const result = await requireUser(requestWith(await clientToken()));

    expect(result).not.toBeInstanceOf(Response);
    expect(result).toEqual({
      user: {
        id: 'client-1',
        name: 'Amine Gharbi',
        email: 'client@proxiservice.tn',
        phone: '+21622123456',
        role: 'CLIENT',
        createdAt: new Date('2026-12-01T10:00:00Z'),
      },
    });
    expect(findUnique.mock.calls[0][0].where).toEqual({ id: 'client-1' });
    expect(findUnique.mock.calls[0][0].select.passwordHash).toBeUndefined();
  });

  it('lets any role through', async () => {
    expect(await requireUser(requestWith(await providerToken()))).not.toBeInstanceOf(Response);
  });

  it('answers 401 without a token', async () => {
    await expectUnauthenticated(await requireUser(requestWith()));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each(['garbage', 'a.b.c', ''])('answers 401 for the token "%s"', async (token) => {
    await expectUnauthenticated(await requireUser(requestWith(token)));
  });

  it('answers 401 for a valid token of a user who no longer exists', async () => {
    const token = await clientToken();
    rows = [];

    await expectUnauthenticated(await requireUser(requestWith(token)));
  });

  it('rejects when JWT_SECRET is missing (a server problem, not a 401)', async () => {
    const token = await clientToken();
    vi.stubEnv('JWT_SECRET', '');

    await expect(requireUser(requestWith(token))).rejects.toThrow(/JWT_SECRET is not set/);
  });
});

describe('requireRole', () => {
  it('lets through a user who has the role', async () => {
    const result = await requireRole(requestWith(await providerToken()), 'PROVIDER');

    expect(result).not.toBeInstanceOf(Response);
    expect((result as { user: { id: string; role: string } }).user).toMatchObject({
      id: 'provider-1',
      role: 'PROVIDER',
    });
  });

  it('answers 403 to a client on a route for providers, with the exact body and headers', async () => {
    await expectForbidden(await requireRole(requestWith(await clientToken()), 'PROVIDER'));
  });

  it('answers 403 to a provider on a route for clients', async () => {
    await expectForbidden(await requireRole(requestWith(await providerToken()), 'CLIENT'));
  });

  it('accepts several allowed roles', async () => {
    for (const token of [await clientToken(), await providerToken()]) {
      const result = await requireRole(requestWith(token), 'CLIENT', 'PROVIDER');

      expect(result).not.toBeInstanceOf(Response);
    }
  });

  it('lets an admin through requireRole(..., "ADMIN"): the guard of every route in api/admin', async () => {
    const result = await requireRole(requestWith(await adminToken()), 'ADMIN');

    expect(result).not.toBeInstanceOf(Response);
    expect((result as { user: { id: string; role: string } }).user).toMatchObject({
      id: 'admin-1',
      role: 'ADMIN',
    });
  });

  it('answers 403 to a client and to a provider on an admin route, with the exact body', async () => {
    await expectForbidden(await requireRole(requestWith(await clientToken()), 'ADMIN'));
    await expectForbidden(await requireRole(requestWith(await providerToken()), 'ADMIN'));
  });

  it('answers 403 to an admin on a route for providers: an admin is not a super provider', async () => {
    await expectForbidden(await requireRole(requestWith(await adminToken()), 'PROVIDER'));
  });

  it('answers 401, not 403, to nobody on an admin route', async () => {
    await expectUnauthenticated(await requireRole(requestWith(), 'ADMIN'));
  });

  it('uses the role of the database for an admin too (a demoted admin loses the access at once)', async () => {
    const token = await adminToken(); // the token says ADMIN
    rows[2].role = 'CLIENT'; // the database now says CLIENT

    await expectForbidden(await requireRole(requestWith(token), 'ADMIN'));
  });

  it('answers 403 when the role is in none of the allowed ones', async () => {
    rows[0].role = 'SOMEONE_ELSE';

    await expectForbidden(
      await requireRole(requestWith(await clientToken()), 'PROVIDER', 'CLIENT'),
    );
  });

  it('answers 401, not 403, when nobody is logged in', async () => {
    await expectUnauthenticated(await requireRole(requestWith(), 'PROVIDER'));
    await expectUnauthenticated(await requireRole(requestWith('garbage'), 'PROVIDER'));
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('answers 401 for a valid token of a deleted user, not 403', async () => {
    const token = await providerToken();
    rows = [];

    await expectUnauthenticated(await requireRole(requestWith(token), 'PROVIDER'));
  });

  it('uses the role of the database, not the one written in the token (demoted)', async () => {
    const token = await providerToken(); // the token says PROVIDER
    rows[1].role = 'CLIENT'; // the database now says CLIENT

    await expectForbidden(await requireRole(requestWith(token), 'PROVIDER'));
  });

  it('uses the role of the database, not the one written in the token (promoted)', async () => {
    const token = await clientToken(); // the token says CLIENT
    rows[0].role = 'PROVIDER'; // the database now says PROVIDER

    const result = await requireRole(requestWith(token), 'PROVIDER');

    expect(result).not.toBeInstanceOf(Response);
    expect((result as { user: { role: string } }).user.role).toBe('PROVIDER');
  });

  it('reads the user again at each request (no cache of the role)', async () => {
    const token = await providerToken();

    expect(await requireRole(requestWith(token), 'PROVIDER')).not.toBeInstanceOf(Response);
    rows[1].role = 'CLIENT';
    await expectForbidden(await requireRole(requestWith(token), 'PROVIDER'));
    expect(findUnique).toHaveBeenCalledTimes(2);
  });
});

describe('a session that began before a password change', () => {
  it('gets the usual 401 from requireUser and from requireRole, with the token that was issued before', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
    const token = await clientToken();
    vi.setSystemTime(new Date('2026-12-09T10:05:00Z'));
    rows[0].passwordChangedAt = new Date('2026-12-09T10:03:00Z'); // the password was changed since

    await expectUnauthenticated(await requireUser(requestWith(token)));
    await expectUnauthenticated(await requireRole(requestWith(token), 'CLIENT'));
    vi.useRealTimers();
  });

  it('lets a token that was issued after the change through', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:00:00Z'));
    rows[0].passwordChangedAt = new Date('2026-12-09T09:59:00Z');
    const token = await clientToken();

    expect(await requireRole(requestWith(token), 'CLIENT')).not.toBeInstanceOf(Response);
    vi.useRealTimers();
  });
});

describe('a provider that an admin suspended', () => {
  it('gets the usual 401 from requireUser and from requireRole, with the token they still hold', async () => {
    const token = await providerToken();
    rows[1].providerProfile = { status: 'SUSPENDED' };

    await expectUnauthenticated(await requireUser(requestWith(token)));
    await expectUnauthenticated(await requireRole(requestWith(token), 'PROVIDER'));
    await expectUnauthenticated(await requireRole(requestWith(token), 'CLIENT', 'PROVIDER'));
  });

  it('is let in again when the admin approves them again', async () => {
    const token = await providerToken();
    rows[1].providerProfile = { status: 'SUSPENDED' };
    await expectUnauthenticated(await requireRole(requestWith(token), 'PROVIDER'));

    rows[1].providerProfile = { status: 'APPROVED' };

    expect(await requireRole(requestWith(token), 'PROVIDER')).not.toBeInstanceOf(Response);
  });

  it.each(['APPROVED', 'PENDING'])('is not blocked while %s', async (status) => {
    rows[1].providerProfile = { status };

    expect(await requireRole(requestWith(await providerToken()), 'PROVIDER')).not.toBeInstanceOf(
      Response,
    );
  });
});

describe('the usage pattern of a route', () => {
  // The three lines that every protected route starts with.
  async function route(request: Request): Promise<Response> {
    const auth = await requireRole(request, 'PROVIDER');
    if (auth instanceof Response) return auth;
    const { user } = auth;
    return Response.json({ hello: user.name });
  }

  it('sends the guard answer back unchanged, and goes on for a user who passes', async () => {
    expect((await route(requestWith())).status).toBe(401);
    expect((await route(requestWith(await clientToken()))).status).toBe(403);

    const ok = await route(requestWith(await providerToken()));

    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ hello: 'Sami Trabelsi' });
  });
});
