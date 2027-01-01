import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/auth/register/route';
import { verifyCode } from '@/lib/auth/code';
import { verifyPassword } from '@/lib/auth/password';
import { verifyToken } from '@/lib/auth/session';
import { sendCode } from '@/lib/mail';

// No database: Prisma is replaced by a small fake. `store` is the users table. The fake transaction
// really rolls back: when its callback throws, what it created is removed.
type Row = Record<string, unknown>;
const { findUnique, create, transaction, store, codes, codeCreate, codeDelete, afterQueue } =
  vi.hoisted(() => ({
    findUnique: vi.fn(),
    create: vi.fn(),
    transaction: vi.fn(),
    store: [] as Record<string, unknown>[],
    // The verification codes that were stored, and the work that runs after the answer.
    codes: [] as Record<string, unknown>[],
    codeCreate: vi.fn(),
    codeDelete: vi.fn(),
    afterQueue: [] as Array<() => unknown>,
  }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    user: { findUnique },
    verificationCode: { create: codeCreate, deleteMany: codeDelete },
    $transaction: transaction,
  },
}));
vi.mock('next/server', () => ({ after: (callback: () => unknown) => afterQueue.push(callback) }));
vi.mock('@/lib/mail', () => ({ sendCode: vi.fn(), CODE_VALID_MINUTES: 15 }));

async function runAfter() {
  for (const callback of afterQueue.splice(0)) await callback();
}

const SECRET = 'test-secret-for-register-route-tests-0123456789';
const CREATED_AT = new Date('2026-12-03T10:00:00Z');

const clientBody = {
  name: 'Test',
  email: 't1@test.tn',
  phone: '22123456',
  password: 'Test1234',
  role: 'CLIENT',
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
  codes.length = 0;
  afterQueue.length = 0;
  codeCreate.mockReset().mockImplementation(async ({ data }) => {
    codes.push({ id: `code-${codes.length + 1}`, attempts: 0, usedAt: null, ...data });
    return data;
  });
  codeDelete.mockReset().mockResolvedValue({ count: 0 });
  vi.mocked(sendCode).mockReset().mockResolvedValue(undefined);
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
      emailVerifiedAt: null,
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
    // The code is created with a list of queries; the account with a function.
    if (Array.isArray(callback)) return Promise.all(callback);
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
      // A new account starts with an email that is not verified: a code is sent to it.
      emailVerified: false,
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
      'emailVerifiedAt',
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
    ]);
    expect(create.mock.calls[0][0].data.passwordHash).not.toBe('x');
  });
});

describe('POST /api/auth/register: the email verification code', () => {
  it('stores a code for the new user, as a hash, to verify the email: EMAIL_VERIFY, 15 minutes', async () => {
    const before = Date.now();

    await register(clientBody);

    expect(codes).toHaveLength(1);
    expect(codes[0]).toMatchObject({ userId: 'user-new', purpose: 'EMAIL_VERIFY', attempts: 0 });
    const expiresAt = (codes[0].expiresAt as Date).getTime();
    expect(expiresAt).toBeGreaterThanOrEqual(before + 15 * 60 * 1000);
    expect(expiresAt).toBeLessThanOrEqual(Date.now() + 15 * 60 * 1000);
    expect(codes[0].codeHash).toMatch(/^[0-9a-f]{64}$/);
  });

  it('sends the code AFTER the answer, to the lowercased email, in French by default', async () => {
    const response = await register({ ...clientBody, email: ' T1@Test.TN ' });

    expect(response.status).toBe(201);
    expect(sendCode).not.toHaveBeenCalled(); // the answer did not wait for the email
    await runAfter();

    expect(sendCode).toHaveBeenCalledWith(
      't1@test.tn',
      expect.stringMatching(/^\d{6}$/),
      'EMAIL_VERIFY',
      'fr',
    );
  });

  it('sends the code that was stored: its hash matches, and the code is not stored', async () => {
    await register(clientBody);
    await runAfter();

    const code = vi.mocked(sendCode).mock.calls[0][1];
    expect(verifyCode('user-new', 'EMAIL_VERIFY', code, codes[0].codeHash as string)).toBe(true);
    expect(JSON.stringify(codes)).not.toContain(code);
  });

  it('sends the code in the language of the app, and refuses a language that does not exist', async () => {
    await register({ ...clientBody, language: 'ar' });
    await runAfter();
    expect(vi.mocked(sendCode).mock.calls[0][3]).toBe('ar');

    const bad = await register({ ...clientBody, email: 't2@test.tn', language: 'de' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.fields).toEqual({ language: 'Must be fr, ar or en' });
  });

  it('sends a code to a provider too', async () => {
    await register({ ...clientBody, role: 'PROVIDER' });
    await runAfter();

    expect(sendCode).toHaveBeenCalledTimes(1);
    expect(codes).toHaveLength(1);
  });

  it('does not create or send anything when the sign-up is refused', async () => {
    findUnique.mockResolvedValue({ id: 'someone' });
    expect((await register(clientBody)).status).toBe(409);
    expect((await register({ ...clientBody, email: 'bad' })).status).toBe(400);
    await runAfter();

    expect(codes).toHaveLength(0);
    expect(sendCode).not.toHaveBeenCalled();
  });

  it('still answers 201 when the email can not be sent, and logs the problem without the code', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.mocked(sendCode).mockRejectedValue(new Error('Invalid login: 535 not accepted'));

    const response = await register(clientBody);
    await runAfter();

    expect(response.status).toBe(201);
    expect(store).toHaveLength(1); // the account exists
    expect(log).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(log.mock.calls)).toContain('Invalid login');
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/\d{6}/);
    log.mockRestore();
  });

  it('still answers 201 when the code can not be created: the account exists, the user can ask again', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    codeCreate.mockRejectedValue(new Error('database is down'));

    const response = await register(clientBody);
    await runAfter();

    expect(response.status).toBe(201);
    expect(store).toHaveLength(1);
    expect(sendCode).not.toHaveBeenCalled();
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it('starts the account with an email that is not verified', async () => {
    const body = await (await register(clientBody)).json();

    expect(body.user.emailVerified).toBe(false);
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
