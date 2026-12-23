import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/auth/register/route';
import { verifyPassword } from '@/lib/auth/password';
import { verifyToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a small fake. `store` is the users table. The fake transaction
// really rolls back: when its callback throws, what it created is removed.
type Row = Record<string, unknown>;
const { findUnique, create, transaction, store } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  create: vi.fn(),
  transaction: vi.fn(),
  store: [] as Record<string, unknown>[],
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { user: { findUnique }, $transaction: transaction },
}));

const SECRET = 'test-secret-for-register-route-tests-0123456789';
const CREATED_AT = new Date('2026-12-03T10:00:00Z');

const clientBody = {
  name: 'Test',
  email: 't1@test.tn',
  phone: '22123456',
  password: 'Test1234',
  role: 'CLIENT',
  acceptTerms: true,
};

function register(body: unknown): Promise<Response> {
  const raw = typeof body === 'string' ? body : JSON.stringify(body);
  return POST(
    new Request('http://localhost/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw,
    }),
  );
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  store.length = 0;
  findUnique.mockReset().mockResolvedValue(null);
  create.mockReset().mockImplementation(async ({ data, select }) => {
    // The whole row, passwordHash included; Prisma only returns what `select` asks for.
    const row: Row = {
      id: 'user-new',
      name: data.name,
      email: data.email,
      phone: data.phone,
      passwordHash: data.passwordHash,
      role: data.role,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    };
    store.push(row);
    return Object.fromEntries(
      Object.entries(select as Record<string, boolean>)
        .filter(([, picked]) => picked)
        .map(([key]) => [key, row[key]]),
    );
  });
  transaction.mockReset().mockImplementation(async (callback) => {
    const before = store.length;
    try {
      return await callback({ user: { create } });
    } catch (error) {
      store.length = before; // rollback
      throw error;
    }
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/auth/register: success', () => {
  it('creates a client and answers 201 with a token and the user, never the hash', async () => {
    const response = await register(clientBody);
    const text = await response.text();
    const body = JSON.parse(text);

    expect(response.status).toBe(201);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(Object.keys(body).sort()).toEqual(['token', 'user']);
    expect(body.user).toEqual({
      id: 'user-new',
      name: 'Test',
      email: 't1@test.tn',
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: '2026-12-03T10:00:00.000Z',
    });
    // Neither the field name nor the hash itself appears anywhere in the response.
    expect(text).not.toContain('passwordHash');
    expect(text).not.toContain((store[0] as Row).passwordHash as string);
    expect(text).not.toContain('Test1234');
  });

  it('gives a token that identifies the new user', async () => {
    const body = await (await register(clientBody)).json();

    expect(await verifyToken(body.token)).toEqual({ userId: 'user-new', role: 'CLIENT' });
  });

  it('stores a bcrypt hash of the password, the lowercased email and the normalised phone', async () => {
    await register({ ...clientBody, email: ' T1@Test.TN ', phone: '+216 22 123 456' });

    expect(create).toHaveBeenCalledTimes(1);
    const { data, select } = create.mock.calls[0][0];
    expect(data.email).toBe('t1@test.tn');
    expect(data.phone).toBe('+21622123456');
    expect(data.passwordHash).toMatch(/^\$2[aby]\$10\$/);
    expect(data.passwordHash).not.toBe('Test1234');
    expect(await verifyPassword('Test1234', data.passwordHash)).toBe(true);
    expect(await verifyPassword('test1234', data.passwordHash)).toBe(false);
    // The database is asked for the safe fields only.
    expect(select).not.toHaveProperty('passwordHash');
    expect(Object.keys(select).sort()).toEqual([
      'createdAt',
      'email',
      'id',
      'name',
      'phone',
      'role',
    ]);
  });

  it('does not create a provider profile for a client', async () => {
    await register(clientBody);

    expect(create.mock.calls[0][0].data).not.toHaveProperty('providerProfile');
  });

  it('creates a provider with an empty provider profile that is PENDING, in the same create', async () => {
    const response = await register({ ...clientBody, email: 'p1@test.tn', role: 'PROVIDER' });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.user.role).toBe('PROVIDER');
    expect(await verifyToken(body.token)).toEqual({ userId: 'user-new', role: 'PROVIDER' });
    expect(create.mock.calls[0][0].data.providerProfile).toEqual({
      create: { phone: '+21622123456', bio: '', delegation: '', status: 'PENDING' },
    });
  });

  it('checks the email in lowercase, before hashing', async () => {
    await register({ ...clientBody, email: 'T1@TEST.TN' });

    expect(findUnique).toHaveBeenCalledWith({
      where: { email: 't1@test.tn' },
      select: { id: true },
    });
  });

  it('ignores fields that are not part of the schema (role of admin, id, hash)', async () => {
    await register({
      ...clientBody,
      id: 'cm-hacker',
      passwordHash: 'x',
      isAdmin: true,
      createdAt: '2020-01-01',
    });

    expect(Object.keys(create.mock.calls[0][0].data).sort()).toEqual([
      'email',
      'name',
      'passwordHash',
      'phone',
      'role',
      'termsAcceptedAt',
    ]);
    expect(create.mock.calls[0][0].data.passwordHash).not.toBe('x');
  });
});

describe('POST /api/auth/register: the terms of use', () => {
  it('answers 400 without acceptTerms and creates nothing', async () => {
    const { acceptTerms, ...withoutTerms } = clientBody;
    expect(acceptTerms).toBe(true);

    const response = await register(withoutTerms);

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields).toEqual({ acceptTerms: 'Required' });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('answers 400 when acceptTerms is false', async () => {
    const response = await register({ ...clientBody, acceptTerms: false });

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toEqual({
      acceptTerms: 'You must accept the terms and the privacy policy',
    });
    expect(transaction).not.toHaveBeenCalled();
  });

  it('saves the date of the acceptance with the user, and does not send it back', async () => {
    const before = Date.now();
    const response = await register(clientBody);
    const text = await response.text();

    expect(response.status).toBe(201);
    const termsAcceptedAt = create.mock.calls[0][0].data.termsAcceptedAt as Date;
    expect(termsAcceptedAt).toBeInstanceOf(Date);
    expect(termsAcceptedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(termsAcceptedAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(text).not.toContain('termsAcceptedAt');
  });

  it('also saves it for a provider', async () => {
    await register({ ...clientBody, email: 'p2@test.tn', role: 'PROVIDER' });

    expect(create.mock.calls[0][0].data.termsAcceptedAt).toBeInstanceOf(Date);
  });
});

describe('POST /api/auth/register: 409 EMAIL_TAKEN', () => {
  const emailTakenBody = {
    error: { code: 'EMAIL_TAKEN', message: 'This email is already registered.' },
  };

  it('when the email already exists: nothing is hashed or created', async () => {
    findUnique.mockResolvedValue({ id: 'someone' });

    const response = await register(clientBody);

    expect(response.status).toBe(409);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual(emailTakenBody);
    expect(transaction).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
    expect(store).toHaveLength(0);
  });

  it('when two sign-ups race and the database refuses the second (unique index)', async () => {
    transaction.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), { code: 'P2002' }),
    );

    const response = await register(clientBody);

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(emailTakenBody);
  });

  it('does not hide other database errors', async () => {
    transaction.mockRejectedValue(
      Object.assign(new Error("Can't reach the database"), { code: 'P1001' }),
    );

    await expect(register(clientBody)).rejects.toThrow(/reach the database/);
  });
});

describe('POST /api/auth/register: 400 VALIDATION_ERROR', () => {
  it('reports every missing field', async () => {
    const response = await register({});

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: {
          name: 'Required',
          email: 'Required',
          phone: 'Required',
          password: 'Required',
          role: 'Required',
          acceptTerms: 'Required',
        },
      },
    });
    expect(findUnique).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it.each([
    ['an invalid email', { email: 'nope' }, { email: 'Must be a valid email address' }],
    ['a short password', { password: 'abc123' }, { password: 'Must be at least 8 characters' }],
    [
      'a password of 73 bytes',
      { password: `${'a'.repeat(72)}1` },
      { password: expect.stringMatching(/^Must be at most 72 bytes/) },
    ],
    ['the role ADMIN', { role: 'ADMIN' }, { role: 'Must be CLIENT or PROVIDER' }],
    [
      'a phone that is not Tunisian',
      { phone: '+33612345678' },
      { phone: expect.stringMatching(/^Must be a Tunisian phone number/) },
    ],
  ])('refuses %s without touching the database', async (_label, change, fields) => {
    const response = await register({ ...clientBody, ...change });

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toEqual(fields);
    expect(findUnique).not.toHaveBeenCalled();
    expect(transaction).not.toHaveBeenCalled();
  });

  it('refuses a body that is not valid JSON', async () => {
    const response = await register('{not json');

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: { body: 'Must be valid JSON' },
      },
    });
  });

  it('refuses an empty body', async () => {
    const response = await register('');

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toEqual({ body: 'Must be valid JSON' });
  });

  it.each(['[]', '"text"', '42', 'null', 'true'])(
    'refuses the JSON value %s (not an object)',
    async (raw) => {
      const response = await register(raw);

      expect(response.status).toBe(400);
      expect((await response.json()).error.fields).toEqual({ body: 'Must be a JSON object' });
      expect(transaction).not.toHaveBeenCalled();
    },
  );
});

describe('POST /api/auth/register: the token can not be signed', () => {
  it('creates nobody: the transaction rolls back', async () => {
    vi.stubEnv('JWT_SECRET', '');

    await expect(register(clientBody)).rejects.toThrow(/JWT_SECRET is not set/);

    expect(create).toHaveBeenCalledTimes(1); // the insert ran...
    expect(store).toHaveLength(0); // ...and was rolled back
  });

  it('with a secret that is too short, the same', async () => {
    vi.stubEnv('JWT_SECRET', 'too-short');

    await expect(register(clientBody)).rejects.toThrow(/too short/);

    expect(store).toHaveLength(0);
  });

  it('keeps the user when everything works (the control of the two tests above)', async () => {
    await register(clientBody);

    expect(store).toHaveLength(1);
  });
});
