import { SignJWT } from 'jose';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as refreshRoute } from '@/app/api/auth/refresh/route';
import { refreshLimiter } from '@/lib/auth/refresh-limit';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// POST /api/auth/refresh against the real test database: a token issued before the last password
// change or reset is refused, like on every private route (the refresh route uses the same guard).

const DAY = 24 * 60 * 60;

// A token of `userId` signed `ageSeconds` ago, valid 30 days from then.
function tokenOfAge(userId: string, ageSeconds: number): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ role: 'CLIENT' })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(userId)
    .setIssuedAt(now - ageSeconds)
    .setExpirationTime(now - ageSeconds + 30 * DAY)
    .sign(new TextEncoder().encode(process.env.JWT_SECRET ?? ''));
}

function refresh(token: string): Promise<Response> {
  return refreshRoute(
    new Request('http://localhost/api/auth/refresh', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    }),
  );
}

async function changePasswordAt(userId: string, ageSeconds: number): Promise<void> {
  await prisma.user.update({
    where: { id: userId },
    data: { passwordChangedAt: new Date(Date.now() - ageSeconds * 1000) },
  });
}

beforeEach(async () => {
  await resetDb();
  refreshLimiter.reset();
});
afterAll(disconnectDb);

describe('POST /api/auth/refresh after a password change', () => {
  it('refuses a token that was issued before passwordChangedAt, even one old enough to be renewed', async () => {
    const { user } = await createUser();
    const token = await tokenOfAge(user.id, 3 * DAY);
    await changePasswordAt(user.id, DAY);

    const response = await refresh(token);

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
  });

  it('also refuses a young token (the one that would be given back as it is)', async () => {
    const { user } = await createUser();
    const token = await tokenOfAge(user.id, 60);
    await changePasswordAt(user.id, 10);

    expect((await refresh(token)).status).toBe(401);
  });

  it('renews a token that was issued after the change', async () => {
    const { user } = await createUser();
    await changePasswordAt(user.id, 5 * DAY);
    const token = await tokenOfAge(user.id, 2 * DAY);

    const response = await refresh(token);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.renewed).toBe(true);
    expect(body.token).not.toBe(token);
  });

  it('accepts a user who never changed the password', async () => {
    const { user } = await createUser();

    expect((await refresh(await tokenOfAge(user.id, 2 * DAY))).status).toBe(200);
  });
});
