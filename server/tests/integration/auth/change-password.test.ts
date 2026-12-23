import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as changePasswordRoute } from '@/app/api/auth/change-password/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { changePasswordLimiter } from '@/lib/auth/change-password';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// Changing the password against the real test database: the other "phone" is logged out, the new token
// and the new password work.

const NEW_PASSWORD = 'NewPass456';
const T0 = new Date('2026-12-09T10:00:00.000Z');

const post = (
  handler: (request: Request) => Promise<Response>,
  body: unknown,
  headers: Record<string, string> = {},
) =>
  handler(
    new Request('http://localhost/api/auth/x', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(body),
    }),
  );

const me = (token: string) =>
  meRoute(
    new Request('http://localhost/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
  );

async function login(email: string, password = TEST_PASSWORD) {
  const response = await post(loginRoute, { email, password });
  return { status: response.status, token: (await response.json()).token as string };
}

beforeEach(async () => {
  await resetDb();
  changePasswordLimiter.reset();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(disconnectDb);

describe('POST /api/auth/change-password (real database)', () => {
  it('ends the other session and keeps the caller logged in with the new token', async () => {
    const { user } = await createUser();
    const phone = (await login(user.email)).token;
    const otherPhone = (await login(user.email)).token;
    vi.setSystemTime(new Date(T0.getTime() + 10_000));

    const response = await post(
      changePasswordRoute,
      { currentPassword: TEST_PASSWORD, newPassword: NEW_PASSWORD },
      { Authorization: `Bearer ${phone}` },
    );
    const { token } = await response.json();

    expect(response.status).toBe(200);
    expect((await me(otherPhone)).status).toBe(401);
    expect((await me(phone)).status).toBe(401);
    expect((await me(token)).status).toBe(200);
    expect((await login(user.email)).status).toBe(401);
    expect((await login(user.email, NEW_PASSWORD)).status).toBe(200);
  });
});
