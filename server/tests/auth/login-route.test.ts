import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/auth/login/route';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { verifyToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake with one method, findUnique.
const { findUnique } = vi.hoisted(() => ({ findUnique: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { user: { findUnique } } }));

// Real hashing, but verifyPassword is wrapped in a spy so a test can see that the password is
// compared even when there is no user.
vi.mock('@/lib/auth/password', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/auth/password')>();
  return { ...actual, verifyPassword: vi.fn(actual.verifyPassword) };
});

const SECRET = 'test-secret-for-login-route-tests-0123456789abcdef';
const PASSWORD = 'Demo1234';
const WRONG_ANSWER = {
  error: { code: 'INVALID_CREDENTIALS', message: 'Wrong email or password.' },
};

let storedHash: string;
let rows: Record<string, unknown>[];

beforeAll(async () => {
  storedHash = await hashPassword(PASSWORD);
});

// Behaves like Prisma: finds the row by email and returns only the fields asked for by `select`.
beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.mocked(verifyPassword).mockClear();
  rows = [
    {
      id: 'user-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      passwordHash: storedHash,
      role: 'CLIENT',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      emailVerifiedAt: new Date('2026-12-02T08:00:00Z'),
      updatedAt: new Date('2026-12-01T10:00:00Z'),
    },
    {
      id: 'user-2',
      name: 'Sami Trabelsi',
      email: 'provider@proxiservice.tn',
      phone: '+21698765432',
      passwordHash: storedHash,
      role: 'PROVIDER',
      createdAt: new Date('2026-12-01T10:00:00Z'),
      emailVerifiedAt: null,
      updatedAt: new Date('2026-12-01T10:00:00Z'),
    },
    {
      id: 'admin-1',
      name: 'Admin ProxiService',
      email: 'admin@proxiservice.tn',
      phone: '+21620123456',
      passwordHash: storedHash,
      role: 'ADMIN',
      createdAt: new Date('2026-12-04T10:00:00Z'),
      emailVerifiedAt: new Date('2026-12-04T10:00:00Z'),
      updatedAt: new Date('2026-12-04T10:00:00Z'),
    },
  ];
  findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = rows.find((candidate) => candidate.email === where.email);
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

function login(body: unknown): Promise<Response> {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  return POST(
    new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw,
    }),
  );
}

describe('POST /api/auth/login: success', () => {
  it('answers 200 with a token and the user, never the hash', async () => {
    const response = await login({ email: 'client@proxiservice.tn', password: PASSWORD });
    const text = await response.text();
    const body = JSON.parse(text);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(body).sort()).toEqual(['token', 'user']);
    expect(body.user).toEqual({
      id: 'user-1',
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: '2026-12-01T10:00:00.000Z',
      // The date of the verification never leaves: only whether there is one.
      emailVerified: true,
    });
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain(storedHash);
    expect(text).not.toContain('emailVerifiedAt');
    expect(text).not.toContain(PASSWORD);
  });

  it('gives a token that identifies the user and the role of the database', async () => {
    const client = await (
      await login({ email: 'client@proxiservice.tn', password: PASSWORD })
    ).json();
    const provider = await (
      await login({ email: 'provider@proxiservice.tn', password: PASSWORD })
    ).json();

    expect(await verifyToken(client.token)).toEqual({ userId: 'user-1', role: 'CLIENT' });
    expect(await verifyToken(provider.token)).toEqual({ userId: 'user-2', role: 'PROVIDER' });
  });

  it('logs in the demo admin: 200, the role ADMIN and a token that carries it', async () => {
    const response = await login({ email: 'admin@proxiservice.tn', password: PASSWORD });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.user.role).toBe('ADMIN');
    expect(await verifyToken(body.token)).toEqual({ userId: 'admin-1', role: 'ADMIN' });
  });

  it('finds the user whatever the case or the spaces of the email', async () => {
    const response = await login({ email: '  Client@ProxiService.TN ', password: PASSWORD });

    expect(response.status).toBe(200);
    expect(findUnique.mock.calls[0][0].where).toEqual({ email: 'client@proxiservice.tn' });
  });

  it('ignores a role sent by the client: the role comes from the database', async () => {
    const response = await login({
      email: 'client@proxiservice.tn',
      password: PASSWORD,
      role: 'PROVIDER',
    });
    const body = await response.json();

    expect(body.user.role).toBe('CLIENT');
    expect(await verifyToken(body.token)).toEqual({ userId: 'user-1', role: 'CLIENT' });
  });
});

describe('POST /api/auth/login: 401 INVALID_CREDENTIALS', () => {
  it('for a wrong password', async () => {
    const response = await login({ email: 'client@proxiservice.tn', password: 'Demo12345' });

    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(WRONG_ANSWER);
  });

  it('for an email that has no account', async () => {
    const response = await login({ email: 'nobody@proxiservice.tn', password: PASSWORD });

    expect(response.status).toBe(401);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(WRONG_ANSWER);
  });

  it('gives exactly the same answer for a wrong password and for an unknown email', async () => {
    const wrongPassword = await login({ email: 'client@proxiservice.tn', password: 'Wrong1234' });
    const unknownEmail = await login({ email: 'nobody@proxiservice.tn', password: 'Wrong1234' });

    expect(unknownEmail.status).toBe(wrongPassword.status);
    expect(await unknownEmail.text()).toBe(await wrongPassword.text());
    expect([...unknownEmail.headers].sort()).toEqual([...wrongPassword.headers].sort());
  });

  it('compares the password even when there is no user (no timing difference to exploit)', async () => {
    await login({ email: 'nobody@proxiservice.tn', password: PASSWORD });

    expect(verifyPassword).toHaveBeenCalledTimes(1);
    const [plain, hash] = vi.mocked(verifyPassword).mock.calls[0];
    expect(plain).toBe(PASSWORD);
    expect(hash).toMatch(/^\$2[aby]\$10\$[./A-Za-z0-9]{53}$/); // a real bcrypt hash of cost 10
    expect(hash).not.toBe(storedHash);
  });

  it('compares with the stored hash when the user exists', async () => {
    await login({ email: 'client@proxiservice.tn', password: 'Wrong1234' });

    expect(verifyPassword).toHaveBeenCalledTimes(1);
    expect(vi.mocked(verifyPassword).mock.calls[0][1]).toBe(storedHash);
  });

  it('the password is exact: spaces and case count', async () => {
    for (const password of [
      `${PASSWORD} `,
      ` ${PASSWORD}`,
      PASSWORD.toLowerCase(),
      PASSWORD.toUpperCase(),
    ]) {
      const response = await login({ email: 'client@proxiservice.tn', password });

      expect(response.status, `password ${JSON.stringify(password)}`).toBe(401);
    }
  });

  it('for a user whose stored hash is damaged: 401, not a crash', async () => {
    rows[0].passwordHash = 'not-a-bcrypt-hash';

    const response = await login({ email: 'client@proxiservice.tn', password: PASSWORD });

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(WRONG_ANSWER);
  });

  it('does not give a token', async () => {
    const text = await (
      await login({ email: 'client@proxiservice.tn', password: 'nope1234' })
    ).text();

    expect(text).not.toContain('token');
  });
});

describe('POST /api/auth/login: a provider that an admin suspended (403 ACCOUNT_SUSPENDED)', () => {
  const SUSPENDED_ANSWER = {
    error: { code: 'ACCOUNT_SUSPENDED', message: 'This account is suspended.' },
  };
  const loginProvider = (password = PASSWORD) =>
    login({ email: 'provider@proxiservice.tn', password });

  it('is refused with 403, never cached, and gets no token', async () => {
    rows[1].providerProfile = { status: 'SUSPENDED' };

    const response = await loginProvider();
    const text = await response.text();

    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(JSON.parse(text)).toEqual(SUSPENDED_ANSWER);
    expect(text).not.toContain('token');
  });

  it('asks the database for the status of the profile, in the same query', async () => {
    await loginProvider();

    expect(findUnique).toHaveBeenCalledTimes(1);
    expect(findUnique.mock.calls[0][0].select.providerProfile).toEqual({
      select: { status: true },
    });
  });

  it.each(['APPROVED', 'PENDING'])(
    'lets a %s provider in (a pending one finishes their profile)',
    async (status) => {
      rows[1].providerProfile = { status };

      const response = await loginProvider();
      const body = await response.json();

      expect(response.status).toBe(200);
      expect(body.user.role).toBe('PROVIDER');
      expect(await verifyToken(body.token)).toEqual({ userId: 'user-2', role: 'PROVIDER' });
    },
  );

  it('does not put the provider profile in the answer', async () => {
    rows[1].providerProfile = { status: 'APPROVED' };

    const body = await (await loginProvider()).json();

    expect(Object.keys(body.user).sort()).toEqual([
      'createdAt',
      'email',
      'emailVerified',
      'id',
      'name',
      'phone',
      'role',
    ]);
  });

  it('keeps the same 401 for a WRONG password: only someone who knows the password learns it', async () => {
    rows[1].providerProfile = { status: 'SUSPENDED' };

    const wrong = await loginProvider('Wrong1234');
    const unknown = await login({ email: 'nobody@proxiservice.tn', password: 'Wrong1234' });

    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual(WRONG_ANSWER);
    expect(unknown.status).toBe(401);
  });

  it('compares the password before it looks at the status (same work, same time)', async () => {
    rows[1].providerProfile = { status: 'SUSPENDED' };

    await loginProvider();

    expect(verifyPassword).toHaveBeenCalledTimes(1);
  });

  it('does not touch clients and admins', async () => {
    for (const email of ['client@proxiservice.tn', 'admin@proxiservice.tn']) {
      expect((await login({ email, password: PASSWORD })).status).toBe(200);
    }
  });

  it('lets the provider in again once the admin approves them again', async () => {
    rows[1].providerProfile = { status: 'SUSPENDED' };
    expect((await loginProvider()).status).toBe(403);

    rows[1].providerProfile = { status: 'APPROVED' };
    expect((await loginProvider()).status).toBe(200);
  });
});

describe('POST /api/auth/login: 400 VALIDATION_ERROR', () => {
  it('reports the missing fields', async () => {
    const response = await login({});

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: { email: 'Required', password: 'Required' },
      },
    });
    expect(findUnique).not.toHaveBeenCalled();
  });

  it.each([
    [
      'an invalid email',
      { email: 'nope', password: PASSWORD },
      { email: 'Must be a valid email address' },
    ],
    [
      'an empty password',
      { email: 'client@proxiservice.tn', password: '' },
      { password: 'Required' },
    ],
    [
      'a password of 73 bytes',
      { email: 'client@proxiservice.tn', password: 'a'.repeat(73) },
      { password: 'Must be at most 72 bytes' },
    ],
  ])('refuses %s without touching the database', async (_label, body, fields) => {
    const response = await login(body);

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toEqual(fields);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('does not repeat the register rules: a short password is a 401, not a 400', async () => {
    const response = await login({ email: 'client@proxiservice.tn', password: 'x' });

    expect(response.status).toBe(401);
  });

  it('refuses a body that is not valid JSON, or empty', async () => {
    for (const raw of ['{oops', '']) {
      const response = await login(raw);

      expect(response.status).toBe(400);
      expect((await response.json()).error.fields).toEqual({ body: 'Must be valid JSON' });
    }
  });

  it.each(['[]', '"text"', '42', 'null'])(
    'refuses the JSON value %s (not an object)',
    async (raw) => {
      const response = await login(raw);

      expect(response.status).toBe(400);
      expect((await response.json()).error.fields).toEqual({ body: 'Must be a JSON object' });
      expect(findUnique).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/auth/login: server configuration', () => {
  it('does not answer 200 when the token can not be signed (JWT_SECRET missing)', async () => {
    vi.stubEnv('JWT_SECRET', '');

    await expect(login({ email: 'client@proxiservice.tn', password: PASSWORD })).rejects.toThrow(
      /JWT_SECRET is not set/,
    );
  });
});
