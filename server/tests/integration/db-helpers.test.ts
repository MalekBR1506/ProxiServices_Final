import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { verifyPassword } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../helpers/db';

// Runs against the real test database (npm run test:integration). It checks the helpers that the
// next integration tests (register, login, sessions) are built on.

beforeEach(resetDb);
afterAll(disconnectDb);

describe('createUser', () => {
  it('stores a client by default, with a hash that verifyPassword accepts', async () => {
    const { user, password } = await createUser();

    expect(user.role).toBe('CLIENT');
    expect(password).toBe(TEST_PASSWORD);
    expect(user.passwordHash).not.toBe(password);
    expect(await verifyPassword(password, user.passwordHash)).toBe(true);
    expect(await verifyPassword('Wrong1234', user.passwordHash)).toBe(false);
  });

  it('creates a provider, with its own password and details when asked', async () => {
    const { user, password } = await createUser({
      role: 'PROVIDER',
      name: 'Sami Trabelsi',
      email: 'sami@test.tn',
      password: 'Another1234',
    });

    expect(user).toMatchObject({ role: 'PROVIDER', name: 'Sami Trabelsi', email: 'sami@test.tn' });
    expect(await verifyPassword(password, user.passwordHash)).toBe(true);
  });

  it('gives a different email to each user, so two can exist at once', async () => {
    const first = await createUser();
    const second = await createUser();

    expect(first.user.email).not.toBe(second.user.email);
    expect(await prisma.user.count()).toBe(2);
  });

  it('keeps the email unique, as the database does', async () => {
    await createUser({ email: 'same@test.tn' });

    await expect(createUser({ email: 'same@test.tn' })).rejects.toThrow();
  });
});

describe('resetDb', () => {
  it('empties the users table', async () => {
    await createUser();
    await createUser({ role: 'PROVIDER' });
    expect(await prisma.user.count()).toBe(2);

    await resetDb();

    expect(await prisma.user.count()).toBe(0);
  });

  it('also removes what hangs on a user (a provider profile) without a foreign key error', async () => {
    const { user } = await createUser({ role: 'PROVIDER' });
    await prisma.providerProfile.create({
      data: {
        userId: user.id,
        bio: 'Plombier',
        phone: '+21622123456',
        area: 'Tunis',
        governorate: 'TUNIS',
      },
    });

    await resetDb();

    expect(await prisma.providerProfile.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
  });

  it('also removes the admin log and its admin, which the foreign key would otherwise keep', async () => {
    const { user } = await createUser({ role: 'ADMIN' });
    await prisma.adminAction.create({
      data: {
        adminId: user.id,
        action: 'PROVIDER_APPROVED',
        targetType: 'PROVIDER',
        targetId: 'some-profile',
      },
    });

    await resetDb();

    expect(await prisma.adminAction.count()).toBe(0);
    expect(await prisma.user.count()).toBe(0);
  });
});
