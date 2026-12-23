import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as changePasswordRoute } from '@/app/api/auth/change-password/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { changePasswordLimiter } from '@/lib/auth/change-password';
import { signToken } from '@/lib/auth/session';
import { sendPasswordChanged } from '@/lib/mail';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// The alert e-mail after a password change, against the real test database (npm run test:integration).
// The sender is a spy (tests/helpers/integration-setup.ts): nothing is sent.

const NEW_PASSWORD = 'NewPass456';

beforeEach(async () => {
  await resetDb();
  changePasswordLimiter.reset();
  vi.mocked(sendPasswordChanged).mockReset().mockResolvedValue(undefined);
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T10:00:00.000Z'));
});

afterAll(disconnectDb);

const call = (token: string, body: unknown) =>
  changePasswordRoute(
    new Request('http://localhost/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
  );

const me = (token: string) =>
  meRoute(
    new Request('http://localhost/api/auth/me', { headers: { Authorization: `Bearer ${token}` } }),
  );

describe('change password: alert e-mail and other sessions', () => {
  it('ends the other sessions and sends the alert to the account address in the app language', async () => {
    const { user } = await createUser({ role: 'CLIENT', name: 'Leila Karoui' });
    const phoneA = await signToken({ userId: user.id, role: 'CLIENT' });
    const phoneB = await signToken({ userId: user.id, role: 'CLIENT' });

    vi.setSystemTime(new Date('2026-12-23T10:00:10.000Z'));
    const response = await call(phoneA, {
      currentPassword: TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
      language: 'ar',
    });
    expect(response.status).toBe(200);
    const { token } = (await response.json()) as { token: string };

    expect(sendPasswordChanged).toHaveBeenCalledTimes(1);
    expect(sendPasswordChanged).toHaveBeenCalledWith(user.email, 'ar');

    expect((await me(phoneA)).status).toBe(401);
    expect((await me(phoneB)).status).toBe(401);
    expect((await me(token)).status).toBe(200);
  });

  it('sends nothing when the current password is wrong', async () => {
    const { user } = await createUser({ role: 'CLIENT', name: 'Leila Karoui' });
    const token = await signToken({ userId: user.id, role: 'CLIENT' });
    const response = await call(token, {
      currentPassword: 'WrongPass9',
      newPassword: NEW_PASSWORD,
    });
    expect(response.status).toBe(400);
    expect(sendPasswordChanged).not.toHaveBeenCalled();
  });
});
