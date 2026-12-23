import { SignJWT } from 'jose';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as forgotPasswordRoute } from '@/app/api/auth/forgot-password/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { POST as resetPasswordRoute } from '@/app/api/auth/reset-password/route';
import { resetLimiters } from '@/lib/auth/reset-password';
import { sendCode } from '@/lib/mail';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// A password change ends the sessions that began before it, against the real test database
// (npm run test:integration). The whole flow goes through the real routes: log in on two "phones",
// forgot password, the code from the email, reset password. Then each token is used on GET /api/auth/me.
// (`after` and sendCode are replaced in tests/helpers/integration-setup.ts: the code that "was sent" is
// read from sendCode.mock.calls.)

const NEW_PASSWORD = 'NewPass456';
const T0 = new Date('2026-12-09T10:00:00.000Z');
const SECOND = 1000;
const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

let nextIp = 0;

function post(handler: (request: Request) => Promise<Response>, body: unknown) {
  return handler(
    new Request('http://localhost/api/auth/x', {
      method: 'POST',
      // Each call has its own IP address: the limits per IP are not what is tested here.
      headers: { 'Content-Type': 'application/json', 'x-forwarded-for': `10.1.0.${++nextIp}` },
      body: JSON.stringify(body),
    }),
  );
}

const me = (token: string) =>
  meRoute(
    new Request('http://localhost/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
  );

async function login(email: string, password = TEST_PASSWORD) {
  const response = await post(loginRoute, { email, password });
  return { status: response.status, token: (await response.json()).token as string };
}

// Forgot password, read the code from the email, reset. Returns the answer of the reset.
async function resetPassword(email: string, newPassword = NEW_PASSWORD) {
  expect((await post(forgotPasswordRoute, { email })).status).toBe(200);
  const calls = vi.mocked(sendCode).mock.calls;
  const code = calls[calls.length - 1][1];
  return post(resetPasswordRoute, { email, code, newPassword });
}

async function expectUnauthenticated(token: string) {
  const response = await me(token);
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual(UNAUTHENTICATED);
}

beforeEach(async () => {
  await resetDb();
  nextIp = 0;
  for (const limiter of Object.values(resetLimiters)) limiter.reset();
  vi.mocked(sendCode).mockClear();
  // Only the clock of the code that signs tokens and dates the change: the database and bcrypt do not
  // use it. "Ten seconds later" is then one line, and no test waits.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(disconnectDb);

describe('after a password reset, the sessions that began before it are over', () => {
  it('logs out the other phone: both old tokens give 401, the new token of the reset works', async () => {
    const { user } = await createUser();
    const phoneA = await login(user.email);
    const phoneB = await login(user.email);
    expect((await me(phoneA.token)).status).toBe(200);
    expect((await me(phoneB.token)).status).toBe(200);

    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    const reset = await resetPassword(user.email);

    expect(reset.status).toBe(200);
    const fresh = (await reset.json()).token as string;
    await expectUnauthenticated(phoneA.token);
    await expectUnauthenticated(phoneB.token);
    const answer = await me(fresh);
    expect(answer.status).toBe(200);
    expect((await answer.json()).user.id).toBe(user.id);
  });

  it('writes passwordChangedAt in the database, and the new token is issued in the same second or later', async () => {
    const { user } = await createUser();
    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND + 250));

    const reset = await resetPassword(user.email);

    expect(reset.status).toBe(200);
    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored?.passwordChangedAt).toEqual(new Date(T0.getTime() + 10 * SECOND + 250));
    expect((await me((await reset.json()).token)).status).toBe(200);
  });

  it('lets the user log in again with the new password, and the old password is refused', async () => {
    const { user } = await createUser();
    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    await resetPassword(user.email);

    vi.setSystemTime(new Date(T0.getTime() + 20 * SECOND));
    const again = await login(user.email, NEW_PASSWORD);
    const old = await login(user.email, TEST_PASSWORD);

    expect(again.status).toBe(200);
    expect((await me(again.token)).status).toBe(200);
    expect(old.status).toBe(401);
  });

  it('ends only the sessions of the user who changed their password', async () => {
    const { user } = await createUser();
    const { user: other } = await createUser();
    const phone = await login(user.email);
    const otherPhone = await login(other.email);

    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    await resetPassword(user.email);

    await expectUnauthenticated(phone.token);
    expect((await me(otherPhone.token)).status).toBe(200);
  });

  it('keeps refusing the old token for as long as it would have been valid', async () => {
    const { user } = await createUser();
    const phone = await login(user.email);
    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    await resetPassword(user.email);

    vi.setSystemTime(new Date(T0.getTime() + 6 * 24 * 60 * 60 * SECOND));

    await expectUnauthenticated(phone.token);
  });

  it('a second reset ends the sessions of the first one too', async () => {
    const { user } = await createUser();
    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    const first = await (await resetPassword(user.email, 'FirstPass123')).json();
    expect((await me(first.token)).status).toBe(200);

    vi.setSystemTime(new Date(T0.getTime() + 20 * SECOND));
    const second = await (await resetPassword(user.email, 'SecondPass456')).json();

    await expectUnauthenticated(first.token);
    expect((await me(second.token)).status).toBe(200);
  });

  it('a provider is logged out too', async () => {
    const { user } = await createUser({ role: 'PROVIDER' });
    const phone = await login(user.email);

    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    await resetPassword(user.email);

    await expectUnauthenticated(phone.token);
  });
});

describe('a user who never changed their password', () => {
  it('keeps every valid token: nothing ends their session', async () => {
    const { user } = await createUser();
    const phone = await login(user.email);

    vi.setSystemTime(new Date(T0.getTime() + 5 * 24 * 60 * 60 * SECOND));

    expect((await me(phone.token)).status).toBe(200);
    const stored = await prisma.user.findUnique({ where: { id: user.id } });
    expect(stored?.passwordChangedAt).toBeNull();
  });

  it('a token with no issue date still works (it can not be older than a change that never happened)', async () => {
    const { user } = await createUser();
    const noIat = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setExpirationTime(Math.floor(T0.getTime() / 1000) + 7 * 24 * 60 * 60)
      .sign(new TextEncoder().encode(process.env.JWT_SECRET ?? ''));

    expect((await me(noIat)).status).toBe(200);
  });
});

describe('a token signed by hand, around the moment of a change', () => {
  it('is refused when it was issued before the change, and accepted when issued after', async () => {
    const { user } = await createUser();
    vi.setSystemTime(new Date(T0.getTime() + 10 * SECOND));
    await resetPassword(user.email);
    const changeSecond = Math.floor((T0.getTime() + 10 * SECOND) / 1000);

    const sign = (issuedAt: number) =>
      new SignJWT({ role: 'CLIENT' })
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(user.id)
        .setIssuedAt(issuedAt)
        .setExpirationTime(issuedAt + 7 * 24 * 60 * 60)
        .sign(new TextEncoder().encode(process.env.JWT_SECRET ?? ''));

    await expectUnauthenticated(await sign(changeSecond - 1));
    expect((await me(await sign(changeSecond))).status).toBe(200);
    expect((await me(await sign(changeSecond + 5))).status).toBe(200);
  });
});
