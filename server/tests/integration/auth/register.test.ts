import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/auth/register/route';
import { verifyPassword, verifyToken } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Register against the real test database (npm run test:integration), with no Prisma mock. The unit
// tests of tests/auth/register-route.test.ts cover the logic with a fake database; these cover what
// only a real one can show: what is stored, the unique index, a real rollback.

const SAFE_USER_FIELDS = ['createdAt', 'email', 'id', 'name', 'phone', 'role'];

const clientBody = {
  name: 'Imen Test',
  email: 'imen@test.tn',
  phone: '22123456',
  password: 'Secret1234',
  role: 'CLIENT',
  acceptTerms: true,
};

function register(body: unknown): Promise<Response> {
  return POST(
    new Request('http://localhost/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

beforeEach(resetDb);
afterEach(() => vi.unstubAllEnvs());
afterAll(disconnectDb);

describe('register a client', () => {
  it('answers 201 with a token and the user, and stores one user', async () => {
    const response = await register(clientBody);
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.user).toMatchObject({
      name: 'Imen Test',
      email: 'imen@test.tn',
      phone: '+21622123456',
      role: 'CLIENT',
    });
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.user.findUniqueOrThrow({ where: { id: body.user.id } })).toBeTruthy();
  });

  it('stores a bcrypt hash of the password, never the password', async () => {
    await register(clientBody);

    const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'imen@test.tn' } });
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(stored.passwordHash).not.toContain(clientBody.password);
    expect(await verifyPassword(clientBody.password, stored.passwordHash)).toBe(true);
    expect(await verifyPassword('Secret12345', stored.passwordHash)).toBe(false);
  });

  it('stores the email trimmed and in lowercase', async () => {
    await register({ ...clientBody, email: '  Imen@Test.TN ' });

    expect(await prisma.user.findUnique({ where: { email: 'imen@test.tn' } })).not.toBeNull();
    expect(await prisma.user.count()).toBe(1);
  });

  it.each(['22123456', '22 123 456', '+21622123456', '+216 22 123 456', '22.123-456'])(
    'stores the phone "%s" as +21622123456',
    async (phone) => {
      const response = await register({ ...clientBody, phone });

      expect(response.status).toBe(201);
      const stored = await prisma.user.findUniqueOrThrow({ where: { email: 'imen@test.tn' } });
      expect(stored.phone).toBe('+21622123456');
    },
  );

  it('does not create a provider profile', async () => {
    await register(clientBody);

    expect(await prisma.providerProfile.count()).toBe(0);
  });

  it('gives a token that identifies the stored user', async () => {
    const { token, user } = await (await register(clientBody)).json();

    expect(await verifyToken(token)).toEqual({ userId: user.id, role: 'CLIENT' });
  });
});

describe('the terms of use at sign-up', () => {
  it('accepts a sign-up without acceptTerms and leaves termsAcceptedAt null', async () => {
    const { acceptTerms, ...withoutTerms } = clientBody;
    expect(acceptTerms).toBe(true);

    const response = await register(withoutTerms);

    expect(response.status).toBe(201);
    const { user } = await response.json();
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).termsAcceptedAt,
    ).toBeNull();
  });

  it('refuses acceptTerms: false (400) and creates no user', async () => {
    const response = await register({ ...clientBody, acceptTerms: false });

    expect(response.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });

  it('saves the date of the acceptance in termsAcceptedAt', async () => {
    const before = Date.now() - 1000;
    const { user } = await (await register(clientBody)).json();

    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.termsAcceptedAt).toBeInstanceOf(Date);
    expect(stored.termsAcceptedAt!.getTime()).toBeGreaterThanOrEqual(before);
    expect(stored.termsAcceptedAt!.getTime()).toBeLessThanOrEqual(Date.now() + 1000);
  });
});

describe('register a provider', () => {
  const providerBody = { ...clientBody, email: 'sami@test.tn', role: 'PROVIDER' };

  it('creates the provider profile, linked to the user', async () => {
    const response = await register(providerBody);
    const { user } = await response.json();

    expect(response.status).toBe(201);
    expect(user.role).toBe('PROVIDER');
    const profile = await prisma.providerProfile.findUniqueOrThrow({
      where: { userId: user.id },
    });
    expect(profile).toMatchObject({
      userId: user.id,
      phone: '+21622123456',
      bio: '',
      delegation: '',
    });
    expect(await prisma.providerProfile.count()).toBe(1);
  });

  it('gives a token with the provider role', async () => {
    const { token, user } = await (await register(providerBody)).json();

    expect(await verifyToken(token)).toEqual({ userId: user.id, role: 'PROVIDER' });
  });
});

describe('the same email twice: 409 EMAIL_TAKEN', () => {
  const EMAIL_TAKEN = {
    error: { code: 'EMAIL_TAKEN', message: 'This email is already registered.' },
  };

  it('refuses the second register and keeps the first account as it was', async () => {
    await register(clientBody);
    const first = await prisma.user.findUniqueOrThrow({ where: { email: 'imen@test.tn' } });

    const response = await register({ ...clientBody, name: 'Someone Else', password: 'Other1234' });

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual(EMAIL_TAKEN);
    expect(await prisma.user.count()).toBe(1);
    expect(await prisma.user.findUniqueOrThrow({ where: { email: 'imen@test.tn' } })).toEqual(
      first,
    );
  });

  it('also refuses the same email in another case, or with spaces around it', async () => {
    await register(clientBody);

    const response = await register({ ...clientBody, email: ' IMEN@Test.tn ' });

    expect(response.status).toBe(409);
    expect(await prisma.user.count()).toBe(1);
  });

  it('refuses an email that was created by another way (createUser)', async () => {
    await createUser({ email: 'taken@test.tn' });

    const response = await register({ ...clientBody, email: 'taken@test.tn' });

    expect(response.status).toBe(409);
    expect(await prisma.user.count()).toBe(1);
  });

  it('lets only one of two registers sent at the same moment succeed', async () => {
    const responses = await Promise.all([register(clientBody), register(clientBody)]);

    expect(responses.map((response) => response.status).sort()).toEqual([201, 409]);
    expect(await prisma.user.count()).toBe(1);
  });

  it('does not create a provider profile for the refused register', async () => {
    await createUser({ email: 'taken@test.tn' });

    await register({ ...clientBody, email: 'taken@test.tn', role: 'PROVIDER' });

    expect(await prisma.providerProfile.count()).toBe(0);
  });
});

describe('nothing is stored when the register fails', () => {
  it('on invalid input (400)', async () => {
    const response = await register({ ...clientBody, password: 'short', phone: '123' });

    expect(response.status).toBe(400);
    expect(await prisma.user.count()).toBe(0);
  });

  it('when the token can not be signed: the user and the provider profile roll back', async () => {
    vi.stubEnv('JWT_SECRET', '');

    await expect(register({ ...clientBody, role: 'PROVIDER' })).rejects.toThrow(/JWT_SECRET/);

    expect(await prisma.user.count()).toBe(0);
    expect(await prisma.providerProfile.count()).toBe(0);
  });
});

describe('the hash never leaves the server', () => {
  it('is not in the 201, 409 or 400 answers, and the user has only the safe fields', async () => {
    const created = await register({ ...clientBody, role: 'PROVIDER' });
    const createdText = await created.clone().text();
    const { user } = await created.json();
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });

    const taken = await register(clientBody);
    const invalid = await register({ ...clientBody, email: 'not-an-email' });

    expect(Object.keys(user).sort()).toEqual(SAFE_USER_FIELDS);
    for (const text of [createdText, await taken.text(), await invalid.text()]) {
      expect(text).not.toContain(stored.passwordHash);
      expect(text).not.toContain(clientBody.password);
      expect(text.toLowerCase()).not.toContain('passwordhash');
    }
  });

  it('is not in the answer when the body tries to send a hash or an id', async () => {
    const response = await register({
      ...clientBody,
      passwordHash: 'forced-hash',
      id: 'forced-id',
    });
    const { user } = await response.json();

    expect(user.id).not.toBe('forced-id');
    const stored = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(stored.passwordHash).not.toBe('forced-hash');
  });
});
