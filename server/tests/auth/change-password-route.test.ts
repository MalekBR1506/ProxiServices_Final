import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/auth/change-password/route';
import { changePasswordLimiter } from '@/lib/auth/change-password';
import { hashPassword, verifyPassword } from '@/lib/auth/password';
import { signToken } from '@/lib/auth/session';

// No database: Prisma is replaced by a fake that holds one user.
const db = vi.hoisted(() => ({ user: null as Record<string, unknown> | null }));
const prismaMock = vi.hoisted(() => ({
  user: {
    findUnique: vi.fn(async () => db.user),
    update: vi.fn(async ({ data }: { data: Record<string, unknown> }) =>
      Object.assign(db.user as object, data),
    ),
  },
  verificationCode: { deleteMany: vi.fn(async () => ({ count: 0 })) },
  $transaction: vi.fn(async (work: Promise<unknown>[]) => Promise.all(work)),
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));
const mailMock = vi.hoisted(() => ({ sendPasswordChanged: vi.fn(async () => undefined) }));
vi.mock('@/lib/mail', () => mailMock);
// `after` only works inside a real request of Next.js: here it runs its callback at once.
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (callback: () => unknown) => {
    void callback();
  },
}));

const SECRET = 'test-secret-for-change-password-tests-0123456789abcdef';
const OLD = 'OldPass123';
const NEW = 'NewPass456';

const call = async (body: unknown, loggedIn = true) => {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (loggedIn) {
    headers.Authorization = `Bearer ${await signToken({ userId: 'user-1', role: 'CLIENT' })}`;
  }
  return POST(
    new Request('http://localhost/api/auth/change-password', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    }),
  );
};

beforeEach(async () => {
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.clearAllMocks();
  changePasswordLimiter.reset();
  db.user = {
    id: 'user-1',
    name: 'Amine',
    email: 'client@proxiservice.tn',
    phone: '+21622123456',
    role: 'CLIENT',
    createdAt: new Date('2026-12-01T10:00:00Z'),
    emailVerifiedAt: new Date('2026-12-01T10:00:00Z'),
    passwordChangedAt: null,
    providerProfile: null,
    passwordHash: await hashPassword(OLD),
  };
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('POST /api/auth/change-password', () => {
  it('stores the new password and its date, drops reset codes and answers a new token', async () => {
    const response = await call({ currentPassword: OLD, newPassword: NEW });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(typeof body.token).toBe('string');
    expect(body.user).toMatchObject({ id: 'user-1', emailVerified: true });
    expect(JSON.stringify(body)).not.toMatch(/passwordHash/);
    expect(await verifyPassword(NEW, db.user?.passwordHash as string)).toBe(true);
    expect(db.user?.passwordChangedAt).toBeInstanceOf(Date);
    expect(prismaMock.verificationCode.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1', purpose: 'PASSWORD_RESET' },
    });
  });

  it('answers 400 on the field currentPassword when it is wrong, and changes nothing', async () => {
    const response = await call({ currentPassword: 'Wrong1234', newPassword: NEW });

    expect(response.status).toBe(400);
    expect((await response.json()).error).toMatchObject({
      code: 'VALIDATION_ERROR',
      fields: { currentPassword: 'Wrong password' },
    });
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it.each([
    [{ newPassword: NEW }, 'currentPassword'],
    [{ currentPassword: OLD }, 'newPassword'],
    [{ currentPassword: OLD, newPassword: 'short1' }, 'newPassword'],
  ])('answers 400 for %j', async (input, field) => {
    const response = await call(input);

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields).toHaveProperty(field);
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });

  it('answers 401 without a token', async () => {
    expect((await call({ currentPassword: OLD, newPassword: NEW }, false)).status).toBe(401);
  });

  it('answers 429 after 5 tries, even with the right password', async () => {
    for (let i = 0; i < 5; i += 1) {
      await call({ currentPassword: 'Wrong1234', newPassword: NEW });
    }
    const response = await call({ currentPassword: OLD, newPassword: NEW });

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).not.toBeNull();
    expect(prismaMock.user.update).not.toHaveBeenCalled();
  });
});

describe('alert e-mail after the change', () => {
  it('sends it to the account address in the language of the app', async () => {
    const response = await call({ currentPassword: OLD, newPassword: NEW, language: 'ar' });
    expect(response.status).toBe(200);
    expect(mailMock.sendPasswordChanged).toHaveBeenCalledTimes(1);
    expect(mailMock.sendPasswordChanged).toHaveBeenCalledWith('client@proxiservice.tn', 'ar');
  });

  it('uses French when the language is missing', async () => {
    await call({ currentPassword: OLD, newPassword: NEW });
    expect(mailMock.sendPasswordChanged).toHaveBeenCalledWith('client@proxiservice.tn', 'fr');
  });

  it('does not send it when the current password is wrong or the new one is the same', async () => {
    await call({ currentPassword: 'WrongPass1', newPassword: NEW });
    await call({ currentPassword: OLD, newPassword: OLD });
    expect(mailMock.sendPasswordChanged).not.toHaveBeenCalled();
  });

  it('still answers 200 when the e-mail can not be sent', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    mailMock.sendPasswordChanged.mockRejectedValueOnce(new Error('smtp down'));
    const response = await call({ currentPassword: OLD, newPassword: NEW });
    expect(response.status).toBe(200);
    expect((await response.json()).token).toBeTruthy();
  });

  it('refuses an unknown language', async () => {
    const response = await call({ currentPassword: OLD, newPassword: NEW, language: 'de' });
    expect(response.status).toBe(400);
    expect(mailMock.sendPasswordChanged).not.toHaveBeenCalled();
  });
});
