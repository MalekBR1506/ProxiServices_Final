import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as changePasswordRoute } from '@/app/api/auth/change-password/route';
import { POST as checkResetCodeRoute } from '@/app/api/auth/check-reset-code/route';
import { POST as forgotPasswordRoute } from '@/app/api/auth/forgot-password/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { POST as registerRoute } from '@/app/api/auth/register/route';
import { POST as resetPasswordRoute } from '@/app/api/auth/reset-password/route';
import { POST as verifyEmailRoute } from '@/app/api/auth/verify-email/route';
import { changePasswordLimiter } from '@/lib/auth/change-password';
import { resetLimiters } from '@/lib/auth/reset-password';
import { verifyLimiters } from '@/lib/auth/verify-email';
import { sendCode } from '@/lib/mail';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// The rules of the codes (reset password, email verification) against the real test database, through
// the real routes. The code that "was sent" is read from sendCode (tests/helpers/integration-setup.ts).

const NEW_PASSWORD = 'NewPass456';
const T0 = new Date('2026-12-09T10:00:00.000Z');
const MINUTE = 60 * 1000;

let nextIp = 0;

const send = (handler: (request: Request) => Promise<Response>, body: unknown, token?: string) =>
  handler(
    new Request('http://localhost/api/auth/x', {
      method: 'POST',
      // Each call has its own IP address, so only the limits per email or per account count.
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': `10.2.0.${++nextIp}`,
        ...(token && { Authorization: `Bearer ${token}` }),
      },
      body: JSON.stringify(body),
    }),
  );

const sentCode = () => {
  const calls = vi.mocked(sendCode).mock.calls;
  return calls[calls.length - 1][1];
};
const wrongCode = (code: string) => String((Number(code) + 1) % 1_000_000).padStart(6, '0');

async function askCode(email: string) {
  expect((await send(forgotPasswordRoute, { email })).status).toBe(200);
  return sentCode();
}

const reset = (email: string, code: string, newPassword = NEW_PASSWORD) =>
  send(resetPasswordRoute, { email, code, newPassword });

const check = (email: string, code: string) => send(checkResetCodeRoute, { email, code });

const errorCode = async (response: Response) => (await response.json()).error.code;

const login = (email: string, password: string) => send(loginRoute, { email, password });

const me = (token: string) =>
  meRoute(
    new Request('http://localhost/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
  );

const later = (ms: number) => vi.setSystemTime(new Date(Date.now() + ms));

function resetLimits() {
  for (const limiter of [
    ...Object.values(resetLimiters),
    ...Object.values(verifyLimiters),
    changePasswordLimiter,
  ]) {
    limiter.reset();
  }
}

beforeEach(async () => {
  await resetDb();
  nextIp = 0;
  resetLimits();
  vi.mocked(sendCode).mockClear();
  // Only Date is faked: "16 minutes later" is one line, and no test waits.
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(disconnectDb);

describe('forgot password', () => {
  it('answers 200 for an unknown email, creates no code and sends nothing', async () => {
    const { user } = await createUser();

    const unknown = await send(forgotPasswordRoute, { email: 'nobody@test.tn' });
    const unknownBody = await unknown.json();
    expect(unknown.status).toBe(200);
    expect(await prisma.verificationCode.count()).toBe(0);
    expect(sendCode).not.toHaveBeenCalled();

    // The same answer as for an email that has an account.
    const known = await send(forgotPasswordRoute, { email: user.email });
    expect(await known.json()).toEqual(unknownBody);
    expect(await prisma.verificationCode.count()).toBe(1);
  });
});

describe('a reset code', () => {
  it('works once', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);

    expect((await reset(user.email, code)).status).toBe(200);
    const again = await reset(user.email, code, 'Another789');

    expect(again.status).toBe(400);
    expect(await errorCode(again)).toBe('INVALID_CODE');
    expect((await login(user.email, NEW_PASSWORD)).status).toBe(200);
    expect((await login(user.email, 'Another789')).status).toBe(401);
  });

  it('works just before 15 minutes', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);
    later(14 * MINUTE);

    expect((await reset(user.email, code)).status).toBe(200);
  });

  it('is expired after 15 minutes', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);
    later(15 * MINUTE + 1000);

    const response = await reset(user.email, code);

    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe('INVALID_CODE');
    expect((await login(user.email, TEST_PASSWORD)).status).toBe(200);
  });

  it('is dead after 5 wrong tries, even with the right code', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);
    for (let i = 0; i < 5; i += 1) {
      expect((await reset(user.email, wrongCode(code))).status).toBe(400);
    }
    // The limit of the route is not what is tested here: only the counter of the code.
    resetLimits();

    const response = await reset(user.email, code);

    expect(response.status).toBe(400);
    expect(await errorCode(response)).toBe('INVALID_CODE');
    expect((await login(user.email, TEST_PASSWORD)).status).toBe(200);
  });

  it('ends the sessions that began before the reset', async () => {
    const { user } = await createUser();
    const old = (await (await login(user.email, TEST_PASSWORD)).json()).token as string;
    later(10_000);

    expect((await reset(user.email, await askCode(user.email))).status).toBe(200);

    expect((await me(old)).status).toBe(401);
  });
});

describe('checking a reset code', () => {
  it('accepts the right code without using it or counting a try', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);
    for (let i = 0; i < 4; i += 1) {
      expect((await check(user.email, wrongCode(code))).status).toBe(400);
    }

    const response = await check(user.email, code);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ valid: true });
    // The fifth try is still there for the reset itself.
    expect((await reset(user.email, code)).status).toBe(200);
  });

  it('shares the 5 wrong tries with the reset', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);
    for (let i = 0; i < 5; i += 1) {
      expect((await check(user.email, wrongCode(code))).status).toBe(400);
    }
    resetLimits();

    expect(await errorCode(await check(user.email, code))).toBe('INVALID_CODE');
    expect(await errorCode(await reset(user.email, code))).toBe('INVALID_CODE');
  });

  it('gives the same answer for an unknown email and an expired code', async () => {
    const { user } = await createUser();
    const code = await askCode(user.email);
    const unknown = await (await check('nobody@test.tn', code)).json();
    later(15 * MINUTE + 1000);

    const expired = await check(user.email, code);

    expect(expired.status).toBe(400);
    expect(await expired.json()).toEqual(unknown);
  });

  it('refuses a malformed code and limits each IP address to 5 requests', async () => {
    const fromOneIp = (code: string) =>
      checkResetCodeRoute(
        new Request('http://localhost/api/auth/x', {
          method: 'POST',
          headers: { 'x-forwarded-for': '10.3.0.1' },
          body: JSON.stringify({ email: 'nobody@test.tn', code }),
        }),
      );

    expect(await errorCode(await fromOneIp('12'))).toBe('VALIDATION_ERROR');
    for (let i = 0; i < 4; i += 1) expect((await fromOneIp('000000')).status).toBe(400);
    expect((await fromOneIp('000000')).status).toBe(429);
  });
});

describe('change password', () => {
  it('refuses a wrong current password: 400 on the field, nothing changes, the session stays', async () => {
    const { user } = await createUser();
    const token = (await (await login(user.email, TEST_PASSWORD)).json()).token as string;
    later(10_000);

    const response = await send(
      changePasswordRoute,
      { currentPassword: 'Wrong1234', newPassword: NEW_PASSWORD },
      token,
    );

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toHaveProperty('currentPassword');
    expect((await me(token)).status).toBe(200);
    expect((await login(user.email, TEST_PASSWORD)).status).toBe(200);
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.passwordChangedAt).toBeNull();
  });
});

describe('email verification', () => {
  it('sets emailVerifiedAt with the code sent at registration, not with a wrong one', async () => {
    const registered = await send(registerRoute, {
      name: 'Leila Karoui',
      email: 'leila@test.tn',
      phone: '22123456',
      password: TEST_PASSWORD,
      role: 'CLIENT',
    });
    const { token, user } = await registered.json();
    const code = sentCode();
    const verifiedAt = async () =>
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).emailVerifiedAt;
    expect(await verifiedAt()).toBeNull();

    expect((await send(verifyEmailRoute, { code: wrongCode(code) }, token)).status).toBe(400);
    expect(await verifiedAt()).toBeNull();

    const response = await send(verifyEmailRoute, { code }, token);

    expect(response.status).toBe(200);
    expect((await response.json()).user.emailVerified).toBe(true);
    expect(await verifiedAt()).toEqual(T0);
  });
});

describe('the rate limit', () => {
  it('answers 429 with Retry-After on the 6th forgot password of an email, known or not', async () => {
    const { user } = await createUser();

    for (const email of [user.email, 'nobody@test.tn']) {
      for (let i = 0; i < 5; i += 1) {
        expect((await send(forgotPasswordRoute, { email })).status).toBe(200);
      }
      const response = await send(forgotPasswordRoute, { email });

      expect(response.status).toBe(429);
      expect(await errorCode(response)).toBe('RATE_LIMITED');
      expect(Number(response.headers.get('retry-after'))).toBeGreaterThan(0);
    }
  });

  it('does not limit the reset per email', async () => {
    for (let i = 0; i < 6; i += 1) {
      expect((await reset('nobody@test.tn', '000000')).status).toBe(400);
    }
  });
});
