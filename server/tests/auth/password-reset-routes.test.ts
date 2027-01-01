import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as forgotPassword } from '@/app/api/auth/forgot-password/route';
import { POST as resetPassword } from '@/app/api/auth/reset-password/route';
import { verifyCode } from '@/lib/auth/code';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { resetLimiters, resetPassword as resetPasswordFn } from '@/lib/auth/reset-password';
import { verifyToken } from '@/lib/auth/session';
import { sendCode } from '@/lib/mail';

// No database and no email: Prisma is replaced by a small in-memory fake (it really applies the
// `where` and the `data` it receives, so the tests check what the code asks the database for), and
// sendCode is a spy. `after` (which runs after the answer is sent) is kept in a list that the tests
// run when they want.
type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  passwordHash: string;
  createdAt: Date;
  emailVerifiedAt: Date | null;
  passwordChangedAt: Date | null;
  providerProfile: { status: string } | null;
};
type CodeRow = {
  id: string;
  userId: string;
  purpose: string;
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  usedAt: Date | null;
  createdAt: Date;
};
type Where = {
  id?: string | { not: string };
  userId?: string;
  purpose?: string;
  usedAt?: null;
  expiresAt?: { gt: Date };
  attempts?: { lt: number };
};

const { db, afterQueue, fake } = vi.hoisted(() => {
  const db = { users: [] as UserRow[], codes: [] as CodeRow[], seq: 0 };
  const afterQueue: Array<() => unknown> = [];

  function matches(row: CodeRow, where: Where): boolean {
    if (typeof where.id === 'string' && row.id !== where.id) return false;
    if (typeof where.id === 'object' && row.id === where.id.not) return false;
    if (where.userId !== undefined && row.userId !== where.userId) return false;
    if (where.purpose !== undefined && row.purpose !== where.purpose) return false;
    if (where.usedAt === null && row.usedAt !== null) return false;
    if (where.expiresAt && !(row.expiresAt.getTime() > where.expiresAt.gt.getTime())) return false;
    if (where.attempts && !(row.attempts < where.attempts.lt)) return false;
    return true;
  }
  const pick = (row: object, select: Record<string, unknown>) =>
    Object.fromEntries(
      Object.keys(select).map((key) => [key, (row as Record<string, unknown>)[key]]),
    );

  const models = {
    user: {
      findUnique: async ({
        where,
        select,
      }: {
        where: { email: string };
        select: Record<string, unknown>;
      }) => {
        const row = db.users.find((user) => user.email === where.email);
        return row ? pick(row, select) : null;
      },
      update: async ({ where, data }: { where: { id: string }; data: Partial<UserRow> }) => {
        const row = db.users.find((user) => user.id === where.id);
        if (!row) throw new Error('user not found');
        Object.assign(row, data);
        return row;
      },
    },
    verificationCode: {
      create: async ({ data }: { data: Partial<CodeRow> & { userId: string } }) => {
        const row = {
          id: `code-${++db.seq}`,
          attempts: 0,
          usedAt: null,
          createdAt: new Date(Date.now() + db.seq),
          ...data,
        } as CodeRow;
        db.codes.push(row);
        return row;
      },
      findFirst: async ({ where, select }: { where: Where; select: Record<string, unknown> }) => {
        const found = db.codes
          .filter((row) => matches(row, where))
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
        return found ? pick(found, select) : null;
      },
      deleteMany: async ({ where }: { where: Where }) => {
        const before = db.codes.length;
        db.codes = db.codes.filter((row) => !matches(row, where));
        return { count: before - db.codes.length };
      },
      updateMany: async ({
        where,
        data,
      }: {
        where: Where;
        data: { attempts?: { increment: number }; usedAt?: Date };
      }) => {
        const rows = db.codes.filter((row) => matches(row, where));
        for (const row of rows) {
          if (data.attempts) row.attempts += data.attempts.increment;
          if (data.usedAt) row.usedAt = data.usedAt;
        }
        return { count: rows.length };
      },
    },
  };
  const prisma = {
    ...models,
    $transaction: (work: unknown) =>
      Array.isArray(work) ? Promise.all(work) : (work as (tx: typeof models) => unknown)(models),
  };
  return { db, afterQueue, fake: { prisma } };
});

vi.mock('@/lib/prisma', () => fake);
vi.mock('next/server', () => ({ after: (callback: () => unknown) => afterQueue.push(callback) }));
vi.mock('@/lib/mail', () => ({ sendCode: vi.fn(), CODE_VALID_MINUTES: 15 }));

const SECRET = 'test-secret-for-password-reset-tests-0123456789abcdef';
const NOW = new Date('2026-12-09T10:00:00.000Z');
const MINUTE = 60 * 1000;
const OLD_PASSWORD = 'OldPass123';
const NEW_PASSWORD = 'NewPass456';
const EMAIL = 'client@proxiservice.tn';

let oldHash: string;
let nextIp = 0;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeAll(async () => {
  oldHash = await hashPassword(OLD_PASSWORD);
});

function user(over: Partial<UserRow> = {}): UserRow {
  return {
    id: 'user-1',
    name: 'Amine Gharbi',
    email: EMAIL,
    phone: '+21622123456',
    role: 'CLIENT',
    passwordHash: oldHash,
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    emailVerifiedAt: null,
    passwordChangedAt: null,
    providerProfile: null,
    ...over,
  };
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [user()];
  db.codes = [];
  db.seq = 0;
  afterQueue.length = 0;
  nextIp = 0;
  for (const limiter of Object.values(resetLimiters)) limiter.reset();
  vi.mocked(sendCode).mockReset().mockResolvedValue(undefined);
  consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  consoleError.mockRestore();
});

afterAll(() => {
  vi.restoreAllMocks();
});

// Every call gets its own IP address, unless a test asks for one: the limit per IP is tested apart.
function post(
  handler: (request: Request) => Promise<Response>,
  body: unknown,
  ip: string = `10.0.0.${++nextIp}`,
): Promise<Response> {
  return handler(
    new Request('http://localhost/api/auth/x', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': ip },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}
const forgot = (body: unknown, ip?: string) => post(forgotPassword, body, ip);
const reset = (body: unknown, ip?: string) => post(resetPassword, body, ip);

async function runAfter() {
  const callbacks = afterQueue.splice(0);
  for (const callback of callbacks) await callback();
}

// Asks for a code the way the app does, and reads it from the email that "was sent".
async function requestCode(email = EMAIL): Promise<string> {
  expect((await forgot({ email })).status).toBe(200);
  await runAfter();
  const calls = vi.mocked(sendCode).mock.calls;
  return calls[calls.length - 1][1];
}

// A 6-digit code that is not this one.
const wrongOf = (code: string) => (code === '000000' ? '111111' : '000000');

const INVALID_CODE = {
  error: { code: 'INVALID_CODE', message: 'The code is wrong or has expired.' },
};

describe('POST /api/auth/forgot-password', () => {
  it('answers 200 { ok: true } for an email that has an account, and stores a code', async () => {
    const response = await forgot({ email: EMAIL });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ ok: true });
    expect(db.codes).toHaveLength(1);
    expect(db.codes[0]).toMatchObject({
      userId: 'user-1',
      purpose: 'PASSWORD_RESET',
      attempts: 0,
      usedAt: null,
      expiresAt: new Date(NOW.getTime() + 15 * MINUTE),
    });
  });

  it('answers the same 200 for an email that has no account, and stores and sends nothing', async () => {
    const known = await forgot({ email: EMAIL });
    const unknown = await forgot({ email: 'nobody@proxiservice.tn' });
    await runAfter();

    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
    expect(Object.fromEntries(unknown.headers)).toEqual(Object.fromEntries(known.headers));
    expect(db.codes).toHaveLength(1); // only the known one
    expect(sendCode).toHaveBeenCalledTimes(1);
  });

  it('stores a hash of the code, never the code, and it is the hash of the code that is sent', async () => {
    const code = await requestCode();

    expect(code).toMatch(/^\d{6}$/);
    expect(db.codes[0].codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(db.codes)).not.toContain(code);
    expect(verifyCode('user-1', 'PASSWORD_RESET', code, db.codes[0].codeHash)).toBe(true);
  });

  it('sends the email AFTER the answer, to the address of the account, with the purpose and the language', async () => {
    await forgot({ email: EMAIL, language: 'ar' });

    expect(sendCode).not.toHaveBeenCalled(); // the answer did not wait for the email
    await runAfter();

    expect(sendCode).toHaveBeenCalledWith(
      EMAIL,
      expect.stringMatching(/^\d{6}$/),
      'PASSWORD_RESET',
      'ar',
    );
  });

  it('writes in French when the language is not given, and refuses a language that does not exist', async () => {
    await forgot({ email: EMAIL });
    await runAfter();
    expect(vi.mocked(sendCode).mock.calls[0][3]).toBe('fr');

    const bad = await forgot({ email: EMAIL, language: 'de' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.fields).toEqual({ language: 'Must be fr, ar or en' });
  });

  it('still answers 200 when the email can not be sent, and logs the problem without the code', async () => {
    vi.mocked(sendCode).mockRejectedValue(new Error('Invalid login: 535 not accepted'));

    const response = await forgot({ email: EMAIL });
    await runAfter();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(consoleError).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(consoleError.mock.calls);
    expect(logged).toContain('Invalid login');
    expect(logged).not.toMatch(/\d{6}/);
  });

  it('ignores the case and the spaces of the email, like the login', async () => {
    const response = await forgot({ email: '  Client@ProxiService.TN ' });

    expect(response.status).toBe(200);
    expect(db.codes).toHaveLength(1);
  });

  it('cancels the old codes: a new request leaves only one code', async () => {
    const first = await requestCode();
    const second = await requestCode();

    expect(db.codes).toHaveLength(1);
    expect(first).not.toBe(second);
    expect(verifyCode('user-1', 'PASSWORD_RESET', first, db.codes[0].codeHash)).toBe(false);
    expect(verifyCode('user-1', 'PASSWORD_RESET', second, db.codes[0].codeHash)).toBe(true);
  });

  it('keeps the codes of other users and other purposes', async () => {
    db.users.push(user({ id: 'user-2', email: 'other@proxiservice.tn' }));
    await requestCode('other@proxiservice.tn');
    db.codes.push({
      id: 'verify-1',
      userId: 'user-1',
      purpose: 'EMAIL_VERIFY',
      codeHash: 'x',
      expiresAt: new Date(NOW.getTime() + MINUTE),
      attempts: 0,
      usedAt: null,
      createdAt: NOW,
    });

    await requestCode();

    expect(db.codes.map((row) => `${row.userId}:${row.purpose}`).sort()).toEqual([
      'user-1:EMAIL_VERIFY',
      'user-1:PASSWORD_RESET',
      'user-2:PASSWORD_RESET',
    ]);
  });

  it('sends no code to a suspended provider, and answers the same 200', async () => {
    db.users = [user({ role: 'PROVIDER', providerProfile: { status: 'SUSPENDED' } })];

    const response = await forgot({ email: EMAIL });
    await runAfter();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(db.codes).toHaveLength(0);
    expect(sendCode).not.toHaveBeenCalled();
  });

  it('sends a code to a provider that is still PENDING', async () => {
    db.users = [user({ role: 'PROVIDER', providerProfile: { status: 'PENDING' } })];

    await forgot({ email: EMAIL });

    expect(db.codes).toHaveLength(1);
  });

  it.each([
    ['no email', {}],
    ['an email that is not an email', { email: 'not-an-email' }],
    ['an email that is a number', { email: 42 }],
    ['an empty email', { email: '' }],
  ])('answers 400 VALIDATION_ERROR for %s', async (_label, body) => {
    const response = await forgot(body);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect(db.codes).toHaveLength(0);
  });

  it.each(['not json', '[]', '"text"'])('answers 400 for the body %s', async (body) => {
    expect((await forgot(body)).status).toBe(400);
  });
});

describe('POST /api/auth/forgot-password: the rate limit', () => {
  it('refuses the 6th request for an email in 15 minutes: 429 RATE_LIMITED with Retry-After', async () => {
    for (let i = 0; i < 5; i++) expect((await forgot({ email: EMAIL })).status).toBe(200);

    const response = await forgot({ email: EMAIL });

    expect(response.status).toBe(429);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(Number(response.headers.get('Retry-After'))).toBe(900);
    expect(await response.json()).toEqual({
      error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' },
    });
  });

  it('counts an email that has no account too, so a 429 does not tell who has an account', async () => {
    for (let i = 0; i < 5; i++) await forgot({ email: 'nobody@proxiservice.tn' });

    expect((await forgot({ email: 'nobody@proxiservice.tn' })).status).toBe(429);
  });

  it('counts the same email written in another case', async () => {
    for (let i = 0; i < 5; i++) await forgot({ email: EMAIL });

    expect((await forgot({ email: 'CLIENT@proxiservice.tn' })).status).toBe(429);
  });

  it('refuses the 6th request from an IP address, whatever the emails', async () => {
    for (let i = 0; i < 5; i++) await forgot({ email: `user${i}@proxiservice.tn` }, '41.226.1.2');

    const response = await forgot({ email: 'another@proxiservice.tn' }, '41.226.1.2');

    expect(response.status).toBe(429);
    expect((await forgot({ email: 'another@proxiservice.tn' }, '41.226.1.3')).status).toBe(200);
  });

  it('does not create a code or send an email for a refused request', async () => {
    for (let i = 0; i < 5; i++) await forgot({ email: EMAIL });
    await runAfter();
    vi.mocked(sendCode).mockClear();

    await forgot({ email: EMAIL });
    await runAfter();

    expect(sendCode).not.toHaveBeenCalled();
  });

  it('allows the email again after 15 minutes', async () => {
    for (let i = 0; i < 5; i++) await forgot({ email: EMAIL });
    vi.advanceTimersByTime(15 * MINUTE);

    expect((await forgot({ email: EMAIL })).status).toBe(200);
  });
});

describe('POST /api/auth/reset-password: the right code', () => {
  it('sets the new password and logs the user in: 200 { token, user } like the login', async () => {
    const code = await requestCode();

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(Object.keys(body).sort()).toEqual(['token', 'user']);
    expect(body.user).toEqual({
      id: 'user-1',
      name: 'Amine Gharbi',
      email: EMAIL,
      phone: '+21622123456',
      role: 'CLIENT',
      createdAt: '2026-12-01T10:00:00.000Z',
      // The code reached the inbox of this email: it is verified now, whatever it was before.
      emailVerified: true,
    });
    expect(JSON.stringify(body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    expect(await verifyToken(body.token)).toEqual({ userId: 'user-1', role: 'CLIENT' });
  });

  it('stores the hash of the new password: the new one works, the old one does not', async () => {
    const code = await requestCode();

    await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(await verifyPassword(NEW_PASSWORD, db.users[0].passwordHash)).toBe(true);
    expect(await verifyPassword(OLD_PASSWORD, db.users[0].passwordHash)).toBe(false);
    expect(db.users[0].passwordHash).not.toContain(NEW_PASSWORD);
  });

  it('writes passwordChangedAt, so the old sessions can be ended, and uses the code up', async () => {
    const code = await requestCode();

    await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(db.users[0].passwordChangedAt).toEqual(NOW);
    expect(db.codes[0].usedAt).toEqual(NOW);
  });

  it('marks the email as verified: the code came to the inbox, so it is theirs', async () => {
    const code = await requestCode();

    await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(db.users[0].emailVerifiedAt).toEqual(NOW);
  });

  it('keeps the date of an email that was verified before', async () => {
    const before = new Date('2026-12-02T08:00:00.000Z');
    db.users[0].emailVerifiedAt = before;
    const code = await requestCode();

    await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(db.users[0].emailVerifiedAt).toEqual(before);
  });

  it('works with the code one millisecond before it expires, and with a PENDING provider', async () => {
    db.users = [user({ role: 'PROVIDER', providerProfile: { status: 'PENDING' } })];
    const code = await requestCode();
    vi.advanceTimersByTime(15 * MINUTE - 1);

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(200);
    expect((await response.json()).user.role).toBe('PROVIDER');
  });

  it('ignores the case and the spaces of the email', async () => {
    const code = await requestCode();

    const response = await reset({
      email: ' CLIENT@proxiservice.tn ',
      code,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(200);
  });

  it('works on the 5th try, after 4 wrong ones', async () => {
    const code = await requestCode();
    for (let i = 0; i < 4; i++) {
      await reset({ email: EMAIL, code: wrongOf(code), newPassword: NEW_PASSWORD });
    }

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(200);
    expect(db.codes[0].attempts).toBe(5);
  });
});

describe('POST /api/auth/reset-password: every failure is the same INVALID_CODE', () => {
  it('refuses a wrong code, counts the attempt, and does not change the password', async () => {
    const code = await requestCode();

    const response = await reset({ email: EMAIL, code: wrongOf(code), newPassword: NEW_PASSWORD });

    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual(INVALID_CODE);
    expect(db.codes[0].attempts).toBe(1);
    expect(db.users[0].passwordHash).toBe(oldHash);
    expect(db.users[0].passwordChangedAt).toBeNull();
  });

  it('gives the same answer for a wrong, an expired, a used and a missing code, and for an unknown email', async () => {
    const answers: Array<[number, unknown]> = [];
    const record = async (response: Response) =>
      answers.push([response.status, await response.json()]);

    // wrong
    const code = await requestCode();
    await record(await reset({ email: EMAIL, code: wrongOf(code), newPassword: NEW_PASSWORD }));
    // expired
    vi.advanceTimersByTime(15 * MINUTE);
    await record(await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD }));
    // used
    const fresh = await requestCode();
    await reset({ email: EMAIL, code: fresh, newPassword: NEW_PASSWORD });
    await record(await reset({ email: EMAIL, code: fresh, newPassword: NEW_PASSWORD }));
    // no code at all for this user
    db.users.push(user({ id: 'user-2', email: 'other@proxiservice.tn' }));
    await record(await reset({ email: 'other@proxiservice.tn', code, newPassword: NEW_PASSWORD }));
    // no account
    await record(await reset({ email: 'nobody@proxiservice.tn', code, newPassword: NEW_PASSWORD }));

    expect(answers).toHaveLength(5);
    for (const answer of answers) expect(answer).toEqual([400, INVALID_CODE]);
  });

  it('refuses a code at the very moment it expires', async () => {
    const code = await requestCode();
    vi.advanceTimersByTime(15 * MINUTE);

    expect((await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD })).status).toBe(400);
    expect(db.users[0].passwordHash).toBe(oldHash);
  });

  it('does not count an attempt on a code that is expired', async () => {
    const code = await requestCode();
    vi.advanceTimersByTime(15 * MINUTE);

    await reset({ email: EMAIL, code: wrongOf(code), newPassword: NEW_PASSWORD });

    expect(db.codes[0].attempts).toBe(0);
  });

  it('kills the code after 5 wrong tries: even the right code is refused afterwards', async () => {
    const code = await requestCode();
    for (let i = 0; i < 5; i++) {
      await reset({ email: EMAIL, code: wrongOf(code), newPassword: NEW_PASSWORD });
      // The limit per IP is not what stops the next try here: the counter of the code is.
      resetLimiters.resetByIp.reset();
    }

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_CODE);
    expect(db.codes[0].attempts).toBe(5);
    expect(db.users[0].passwordHash).toBe(oldHash);
  });

  it('compares only 5 tries when 50 arrive at the same moment: the right code, sent last, is refused', async () => {
    const code = await requestCode();

    // The function of the route, without the rate limit: the counter of the code is what is tested.
    // 49 wrong guesses and then the right code: only the first 5 tries may be compared. If the
    // comparison came before the counter, the right code would be accepted here.
    const tries = [...Array.from({ length: 49 }, () => wrongOf(code)), code];
    const results = await Promise.all(
      tries.map((guess) =>
        resetPasswordFn({ email: EMAIL, code: guess, newPassword: NEW_PASSWORD }),
      ),
    );

    expect(results.every((result) => result.kind === 'invalid-code')).toBe(true);
    expect(db.codes[0].attempts).toBe(5);
    expect(db.users[0].passwordHash).toBe(oldHash);
  });

  it('lets only one of two simultaneous requests with the right code change the password', async () => {
    const code = await requestCode();

    const results = await Promise.all([
      resetPasswordFn({ email: EMAIL, code, newPassword: 'FirstPass123' }),
      resetPasswordFn({ email: EMAIL, code, newPassword: 'SecondPass123' }),
    ]);

    expect(results.map((result) => result.kind).sort()).toEqual(['invalid-code', 'reset']);
    const winner = results.findIndex((result) => result.kind === 'reset');
    const winnerPassword = winner === 0 ? 'FirstPass123' : 'SecondPass123';
    expect(await verifyPassword(winnerPassword, db.users[0].passwordHash)).toBe(true);
  });

  it('refuses a code that was already used', async () => {
    const code = await requestCode();
    expect((await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD })).status).toBe(200);

    const again = await reset({ email: EMAIL, code, newPassword: 'AnotherPass789' });

    expect(again.status).toBe(400);
    expect(await verifyPassword(NEW_PASSWORD, db.users[0].passwordHash)).toBe(true);
  });

  it('refuses the code of another user', async () => {
    db.users.push(user({ id: 'user-2', email: 'other@proxiservice.tn' }));
    const codeOfFirst = await requestCode();
    await requestCode('other@proxiservice.tn');

    const response = await reset({
      email: 'other@proxiservice.tn',
      code: codeOfFirst,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(400);
    expect(db.users[1].passwordHash).toBe(oldHash);
  });

  it('refuses an old code once a new one was asked for', async () => {
    const first = await requestCode();
    const second = await requestCode();

    const old = await reset({ email: EMAIL, code: first, newPassword: NEW_PASSWORD });
    expect(old.status).toBe(400);
    const current = await reset({ email: EMAIL, code: second, newPassword: NEW_PASSWORD });
    expect(current.status).toBe(200);
  });

  it('refuses a suspended provider, even with a code that was sent before the suspension', async () => {
    db.users = [user({ role: 'PROVIDER', providerProfile: { status: 'APPROVED' } })];
    const code = await requestCode();
    db.users[0].providerProfile = { status: 'SUSPENDED' };

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_CODE);
    expect(db.users[0].passwordHash).toBe(oldHash);
  });

  it('does not accept a code that was made for another purpose', async () => {
    const code = await requestCode();
    db.codes[0].purpose = 'EMAIL_VERIFY';

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(400);
  });
});

describe('POST /api/auth/reset-password: the body', () => {
  async function fieldsOf(body: unknown) {
    const response = await reset(body);
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe('VALIDATION_ERROR');
    return json.error.fields as Record<string, string>;
  }

  it('reports every missing field', async () => {
    expect(await fieldsOf({})).toEqual({
      email: 'Required',
      code: 'Required',
      newPassword: 'Required',
    });
  });

  it.each(['12345', '1234567', 'abcdef', '12 456', '', '١٢٣٤٥٦'])(
    'refuses the code "%s": it must be 6 digits',
    async (code) => {
      expect(await fieldsOf({ email: EMAIL, code, newPassword: NEW_PASSWORD })).toEqual({
        code: 'Must be the 6 digits of the code',
      });
    },
  );

  it('refuses a code that is a number: it must be written as text', async () => {
    expect(await fieldsOf({ email: EMAIL, code: 123456, newPassword: NEW_PASSWORD })).toEqual({
      code: 'Must be a string',
    });
  });

  it('applies the rules of the registration to the new password', async () => {
    const send = (newPassword: string) => fieldsOf({ email: EMAIL, code: '123456', newPassword });

    expect(await send('short1')).toEqual({ newPassword: 'Must be at least 8 characters' });
    expect(await send('onlyletters')).toEqual({ newPassword: 'Must contain at least one digit' });
    expect(await send('12345678')).toEqual({ newPassword: 'Must contain at least one letter' });
    expect(Object.keys(await send(`a1${'é'.repeat(36)}`))).toEqual(['newPassword']); // 74 bytes
  });

  it('never reaches the database for a malformed body', async () => {
    await requestCode();
    const before = db.codes[0].attempts;

    await reset({ email: EMAIL, code: 'abc', newPassword: NEW_PASSWORD });

    expect(db.codes[0].attempts).toBe(before);
  });

  it.each(['not json', '[]', '"text"'])('answers 400 for the body %s', async (body) => {
    expect((await reset(body)).status).toBe(400);
  });
});

describe('POST /api/auth/reset-password: the rate limit', () => {
  it('has no limit per email: requests of somebody else do not block the right code', async () => {
    const code = await requestCode();
    for (let i = 0; i < 6; i++) {
      await reset({ email: EMAIL, code: 'abc', newPassword: NEW_PASSWORD }, `41.226.2.${i}`);
    }

    const response = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD }, '41.226.3.1');

    expect(response.status).toBe(200);
  });

  it('refuses the current password as the new one, without using the code up', async () => {
    const code = await requestCode();
    const changed = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });
    expect(changed.status).toBe(200);
    const next = await requestCode();

    const response = await reset({ email: EMAIL, code: next, newPassword: NEW_PASSWORD });

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toHaveProperty('newPassword');
    expect((await reset({ email: EMAIL, code: next, newPassword: 'Autre12345' })).status).toBe(200);
  });

  it('refuses the 6th request from an IP address, whatever the email', async () => {
    for (let i = 0; i < 5; i++) {
      await reset(
        { email: `user${i}@proxiservice.tn`, code: '123456', newPassword: NEW_PASSWORD },
        '41.226.1.2',
      );
    }

    const response = await reset(
      { email: 'x@proxiservice.tn', code: '123456', newPassword: NEW_PASSWORD },
      '41.226.1.2',
    );

    expect(response.status).toBe(429);
  });

  it('does not share its limit with the forgot password route: each has its own counters', async () => {
    for (let i = 0; i < 5; i++) await forgot({ email: EMAIL });
    expect((await forgot({ email: EMAIL })).status).toBe(429);

    const response = await reset({ email: EMAIL, code: '123456', newPassword: NEW_PASSWORD });

    expect(response.status).toBe(400);
  });
});

describe('the whole flow', () => {
  it('forgot password, then the code from the email, then a new password', async () => {
    const forgotResponse = await forgot({ email: EMAIL });
    expect(forgotResponse.status).toBe(200);
    await runAfter();
    const code = vi.mocked(sendCode).mock.calls[0][1];

    const resetResponse = await reset({ email: EMAIL, code, newPassword: NEW_PASSWORD });

    expect(resetResponse.status).toBe(200);
    expect(await verifyPassword(NEW_PASSWORD, db.users[0].passwordHash)).toBe(true);
  });
});
