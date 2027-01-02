import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as resendCode } from '@/app/api/auth/resend-code/route';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route';
import { hashCode, verifyCode } from '@/lib/auth/code';
import { signToken } from '@/lib/auth/session';
import { verifyEmail, verifyLimiters } from '@/lib/auth/verify-email';
import { sendCode } from '@/lib/mail';

// No database and no email: Prisma is replaced by a small in-memory fake (it really applies the
// `where` and the `data` it receives), and sendCode is a spy. `after` (which runs after the answer is
// sent) is kept in a list that the tests run when they want.
type UserRow = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: string;
  createdAt: Date;
  emailVerifiedAt: Date | null;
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
        where: { id: string };
        select: Record<string, unknown>;
      }) => {
        const row = db.users.find((user) => user.id === where.id);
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

const SECRET = 'test-secret-for-verify-email-tests-0123456789abcdef';
const NOW = new Date('2026-12-09T10:00:00.000Z');
const MINUTE = 60 * 1000;
const EMAIL = 'client@proxiservice.tn';

let nextIp = 0;
let consoleError: ReturnType<typeof vi.spyOn>;

function user(over: Partial<UserRow> = {}): UserRow {
  return {
    id: 'user-1',
    name: 'Amine Gharbi',
    email: EMAIL,
    phone: '+21622123456',
    role: 'CLIENT',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    emailVerifiedAt: null,
    providerProfile: null,
    ...over,
  };
}

// A code that is stored for a user, with the code that goes with it.
function storeCode(over: Partial<CodeRow> = {}, code = '482913'): string {
  db.codes.push({
    id: `code-${++db.seq}`,
    userId: 'user-1',
    purpose: 'EMAIL_VERIFY',
    codeHash: hashCode(over.userId ?? 'user-1', (over.purpose ?? 'EMAIL_VERIFY') as never, code),
    expiresAt: new Date(NOW.getTime() + 15 * MINUTE),
    attempts: 0,
    usedAt: null,
    createdAt: new Date(NOW.getTime() + db.seq),
    ...over,
  });
  return code;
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
  for (const limiter of Object.values(verifyLimiters)) limiter.reset();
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
async function post(
  handler: (request: Request) => Promise<Response>,
  body: unknown,
  { token, ip }: { token?: string | null; ip?: string } = {},
): Promise<Response> {
  const bearer =
    token === undefined ? await signToken({ userId: 'user-1', role: 'CLIENT' }) : token;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-forwarded-for': ip ?? `10.0.0.${++nextIp}`,
  };
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  return handler(
    new Request('http://localhost/api/auth/x', {
      method: 'POST',
      headers,
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}
const verify = (body: unknown, options?: { token?: string | null; ip?: string }) =>
  post(verifyEmailRoute, body, options);
const resend = (body?: unknown, options?: { token?: string | null; ip?: string }) =>
  post(resendCode, body, options);

async function runAfter() {
  for (const callback of afterQueue.splice(0)) await callback();
}

const wrongOf = (code: string) => (code === '000000' ? '111111' : '000000');
const INVALID_CODE = {
  error: { code: 'INVALID_CODE', message: 'The code is wrong or has expired.' },
};

describe('POST /api/auth/verify-email: the right code', () => {
  it('verifies the email: 200 { user } with emailVerified true, and the date is written', async () => {
    const code = storeCode();

    const response = await verify({ code });

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const text = await response.text();
    expect(JSON.parse(text)).toEqual({
      user: {
        id: 'user-1',
        name: 'Amine Gharbi',
        email: EMAIL,
        phone: '+21622123456',
        role: 'CLIENT',
        createdAt: '2026-12-01T10:00:00.000Z',
        emailVerified: true,
      },
    });
    expect(text).not.toContain('emailVerifiedAt');
    expect(db.users[0].emailVerifiedAt).toEqual(NOW);
  });

  it('uses the code up, and deletes the other codes of the user for this purpose', async () => {
    const code = storeCode({ id: 'current', createdAt: new Date(NOW.getTime() + 10) });
    storeCode({ id: 'older', createdAt: new Date(NOW.getTime() + 1) }, '111222');
    storeCode({ id: 'reset', purpose: 'PASSWORD_RESET' }, '333444');

    await verify({ code });

    expect(db.codes.map((row) => row.id).sort()).toEqual(['current', 'reset']);
    expect(db.codes.find((row) => row.id === 'current')?.usedAt).toEqual(NOW);
  });

  it('works for a provider and an admin too: any logged-in user', async () => {
    db.users = [user({ id: 'user-2', role: 'PROVIDER', providerProfile: { status: 'PENDING' } })];
    storeCode({ userId: 'user-2' });

    const token = await signToken({ userId: 'user-2', role: 'PROVIDER' });
    const response = await verify({ code: '482913' }, { token });

    expect(response.status).toBe(200);
    expect((await response.json()).user.role).toBe('PROVIDER');
  });

  it('works one millisecond before the code expires', async () => {
    const code = storeCode();
    vi.advanceTimersByTime(15 * MINUTE - 1);

    expect((await verify({ code })).status).toBe(200);
  });

  it('works on the 5th try, after 4 wrong ones', async () => {
    const code = storeCode();
    for (let i = 0; i < 4; i++) await verify({ code: wrongOf(code) });

    expect((await verify({ code })).status).toBe(200);
    expect(db.codes[0].attempts).toBe(5);
  });
});

describe('POST /api/auth/verify-email: every failure is the same INVALID_CODE', () => {
  it('refuses a wrong code, counts the attempt, and leaves the email unverified', async () => {
    const code = storeCode();

    const response = await verify({ code: wrongOf(code) });

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual(INVALID_CODE);
    expect(db.codes[0].attempts).toBe(1);
    expect(db.users[0].emailVerifiedAt).toBeNull();
  });

  it('gives the same answer for a wrong, an expired, a used and a missing code', async () => {
    const answers: Array<[number, unknown]> = [];
    const record = async (response: Response) =>
      answers.push([response.status, await response.json()]);

    const code = storeCode({ id: 'a' });
    await record(await verify({ code: wrongOf(code) })); // wrong
    db.codes[0].expiresAt = new Date(NOW.getTime() - 1);
    await record(await verify({ code })); // expired
    db.codes = [];
    storeCode({ id: 'b', usedAt: new Date(NOW.getTime() - MINUTE) });
    await record(await verify({ code })); // used
    db.codes = [];
    await record(await verify({ code })); // no code at all

    expect(answers).toHaveLength(4);
    for (const answer of answers) expect(answer).toEqual([400, INVALID_CODE]);
  });

  it('kills the code after 5 wrong tries: even the right code is refused afterwards', async () => {
    const code = storeCode();
    for (let i = 0; i < 5; i++) {
      await verify({ code: wrongOf(code) });
      verifyLimiters.verifyByUser.reset(); // the counter of the code is what stops the next try
    }

    const response = await verify({ code });

    expect(response.status).toBe(400);
    expect(db.codes[0].attempts).toBe(5);
    expect(db.users[0].emailVerifiedAt).toBeNull();
  });

  it('compares only 5 tries when 50 arrive at the same moment: the right code, sent last, is refused', async () => {
    const code = storeCode();

    // The function of the route, without the rate limit: the counter of the code is what is tested.
    const tries = [...Array.from({ length: 49 }, () => wrongOf(code)), code];
    const results = await Promise.all(tries.map((guess) => verifyEmail('user-1', guess)));

    expect(results.every((result) => result.kind === 'invalid-code')).toBe(true);
    expect(db.codes[0].attempts).toBe(5);
    expect(db.users[0].emailVerifiedAt).toBeNull();
  });

  it('lets only one of two simultaneous requests with the right code win', async () => {
    const code = storeCode();

    const results = await Promise.all([verifyEmail('user-1', code), verifyEmail('user-1', code)]);

    expect(results.map((result) => result.kind).sort()).toEqual(['invalid-code', 'verified']);
    expect(db.users[0].emailVerifiedAt).toEqual(NOW);
  });

  it('refuses the code of another user and the code of another purpose', async () => {
    db.users.push(user({ id: 'user-2', email: 'other@proxiservice.tn' }));
    const others = storeCode({ userId: 'user-2' });
    const reset = storeCode({ purpose: 'PASSWORD_RESET' }, '777888');

    expect((await verify({ code: others })).status).toBe(400);
    expect((await verify({ code: reset })).status).toBe(400);
    expect(db.users[0].emailVerifiedAt).toBeNull();
  });
});

describe('POST /api/auth/verify-email: already verified, login and body', () => {
  it('answers 200 with the user when the email is verified already, and uses no code', async () => {
    db.users[0].emailVerifiedAt = new Date('2026-12-02T08:00:00.000Z');
    const code = storeCode();

    const response = await verify({ code: wrongOf(code) });

    expect(response.status).toBe(200);
    expect((await response.json()).user.emailVerified).toBe(true);
    expect(db.codes[0].attempts).toBe(0);
    expect(db.users[0].emailVerifiedAt).toEqual(new Date('2026-12-02T08:00:00.000Z'));
  });

  it('answers 401 without a token, and does not touch the codes', async () => {
    const code = storeCode();

    const response = await verify({ code }, { token: null });

    expect(response.status).toBe(401);
    expect(db.codes[0].attempts).toBe(0);
  });

  it('answers 401 for a token of a user who no longer exists', async () => {
    const token = await signToken({ userId: 'ghost', role: 'CLIENT' });

    expect((await verify({ code: '123456' }, { token })).status).toBe(401);
  });

  async function fieldsOf(body: unknown) {
    const response = await verify(body);
    expect(response.status).toBe(400);
    const json = await response.json();
    expect(json.error.code).toBe('VALIDATION_ERROR');
    return json.error.fields as Record<string, string>;
  }

  it('reports a missing code', async () => {
    expect(await fieldsOf({})).toEqual({ code: 'Required' });
  });

  it.each(['12345', '1234567', 'abcdef', '12 456', '', '١٢٣٤٥٦'])(
    'refuses the code "%s": it must be 6 digits',
    async (code) => {
      expect(await fieldsOf({ code })).toEqual({ code: 'Must be the 6 digits of the code' });
    },
  );

  it('refuses a code that is a number: it must be written as text', async () => {
    expect(await fieldsOf({ code: 123456 })).toEqual({ code: 'Must be a string' });
  });

  it('refuses a malformed body, even for a user who is verified already', async () => {
    db.users[0].emailVerifiedAt = NOW;

    expect((await verify({ code: 'abc' })).status).toBe(400);
    expect((await verify('not json')).status).toBe(400);
  });

  it('does not count an attempt for a malformed body', async () => {
    const code = storeCode();

    await verify({ code: 'abc' });

    expect(db.codes[0].attempts).toBe(0);
    expect(code).toHaveLength(6);
  });
});

describe('POST /api/auth/verify-email: the rate limit', () => {
  it('refuses the 6th request of a user in 15 minutes: 429 RATE_LIMITED with Retry-After', async () => {
    const code = storeCode();
    for (let i = 0; i < 5; i++) expect((await verify({ code: wrongOf(code) })).status).toBe(400);

    const response = await verify({ code });

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('900');
    expect((await response.json()).error.code).toBe('RATE_LIMITED');
    expect(db.users[0].emailVerifiedAt).toBeNull();
  });

  it('refuses the 6th request from an IP address, whoever is logged in', async () => {
    for (let i = 0; i < 5; i++) await verify({ code: '123456' }, { ip: '41.226.1.2' });

    const response = await verify({ code: '123456' }, { ip: '41.226.1.2' });

    expect(response.status).toBe(429);
  });

  it('allows the user again after 15 minutes', async () => {
    for (let i = 0; i < 5; i++) await verify({ code: '123456' });
    vi.advanceTimersByTime(15 * MINUTE);

    expect((await verify({ code: '123456' })).status).toBe(400);
  });
});

describe('POST /api/auth/resend-code', () => {
  it('sends a new code AFTER the answer: 200 { ok: true }, to the email of the user, in French by default', async () => {
    const response = await resend();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(await response.json()).toEqual({ ok: true });
    expect(sendCode).not.toHaveBeenCalled(); // the answer did not wait for the email
    await runAfter();

    expect(sendCode).toHaveBeenCalledWith(
      EMAIL,
      expect.stringMatching(/^\d{6}$/),
      'EMAIL_VERIFY',
      'fr',
    );
  });

  it('stores the hash of the code that is sent, for EMAIL_VERIFY, valid 15 minutes', async () => {
    await resend();
    await runAfter();

    const code = vi.mocked(sendCode).mock.calls[0][1];
    expect(db.codes).toHaveLength(1);
    expect(db.codes[0]).toMatchObject({
      userId: 'user-1',
      purpose: 'EMAIL_VERIFY',
      attempts: 0,
      expiresAt: new Date(NOW.getTime() + 15 * MINUTE),
    });
    expect(verifyCode('user-1', 'EMAIL_VERIFY', code, db.codes[0].codeHash)).toBe(true);
    expect(JSON.stringify(db.codes)).not.toContain(code);
  });

  it('cancels the old code: only the new one works', async () => {
    const old = storeCode({}, '111111');

    await resend();
    await runAfter();
    const fresh = vi.mocked(sendCode).mock.calls[0][1];

    expect(db.codes).toHaveLength(1);
    expect((await verify({ code: old === fresh ? wrongOf(fresh) : old })).status).toBe(400);
    expect((await verify({ code: fresh })).status).toBe(200);
  });

  it('keeps the reset codes of the user', async () => {
    storeCode({ purpose: 'PASSWORD_RESET' }, '555666');

    await resend();

    expect(db.codes.map((row) => row.purpose).sort()).toEqual(['EMAIL_VERIFY', 'PASSWORD_RESET']);
  });

  it.each([
    ['no body at all', undefined],
    ['an empty object', {}],
    ['a body with only spaces', '   '],
  ])('accepts %s: the body is optional', async (_label, body) => {
    expect((await resend(body)).status).toBe(200);
  });

  it('sends the code in the language of the app, and refuses a language that does not exist', async () => {
    await resend({ language: 'ar' });
    await runAfter();
    expect(vi.mocked(sendCode).mock.calls[0][3]).toBe('ar');

    const bad = await resend({ language: 'de' });
    expect(bad.status).toBe(400);
    expect((await bad.json()).error.fields).toEqual({ language: 'Must be fr, ar or en' });
  });

  it.each(['not json', '[]', '"text"'])('answers 400 for the body %s', async (body) => {
    expect((await resend(body)).status).toBe(400);
  });

  it('answers 200 and sends nothing when the email is verified already', async () => {
    db.users[0].emailVerifiedAt = NOW;

    const response = await resend();
    await runAfter();

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(db.codes).toHaveLength(0);
    expect(sendCode).not.toHaveBeenCalled();
  });

  it('answers 401 without a token, and sends nothing', async () => {
    const response = await resend(undefined, { token: null });
    await runAfter();

    expect(response.status).toBe(401);
    expect(sendCode).not.toHaveBeenCalled();
  });

  it('still answers 200 when the email can not be sent, and logs the problem without the code', async () => {
    vi.mocked(sendCode).mockRejectedValue(new Error('Invalid login: 535 not accepted'));

    const response = await resend();
    await runAfter();

    expect(response.status).toBe(200);
    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(consoleError.mock.calls)).toContain('Invalid login');
    expect(JSON.stringify(consoleError.mock.calls)).not.toMatch(/\d{6}/);
  });

  it('refuses the 6th request of a user in 15 minutes: 429 RATE_LIMITED with Retry-After', async () => {
    for (let i = 0; i < 5; i++) expect((await resend()).status).toBe(200);
    await runAfter();
    vi.mocked(sendCode).mockClear();

    const response = await resend();
    await runAfter();

    expect(response.status).toBe(429);
    expect(response.headers.get('Retry-After')).toBe('900');
    expect((await response.json()).error.code).toBe('RATE_LIMITED');
    expect(sendCode).not.toHaveBeenCalled();
  });

  it('refuses the 6th request from an IP address', async () => {
    for (let i = 0; i < 5; i++) await resend(undefined, { ip: '41.226.1.2' });

    expect((await resend(undefined, { ip: '41.226.1.2' })).status).toBe(429);
  });

  it('does not share its limit with verify-email: each has its own counters', async () => {
    for (let i = 0; i < 5; i++) await resend();
    expect((await resend()).status).toBe(429);

    expect((await verify({ code: '123456' })).status).toBe(400);
  });
});

describe('the whole flow', () => {
  it('asks for a new code, reads it from the email, and verifies the email', async () => {
    expect((await resend()).status).toBe(200);
    await runAfter();
    const code = vi.mocked(sendCode).mock.calls[0][1];

    const response = await verify({ code });

    expect(response.status).toBe(200);
    expect((await response.json()).user.emailVerified).toBe(true);
    expect(db.users[0].emailVerifiedAt).toEqual(NOW);
  });
});
