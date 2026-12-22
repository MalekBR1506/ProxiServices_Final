import { decodeJwt, SignJWT } from 'jose';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as loginRoute } from '@/app/api/auth/login/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { requireRole, signToken, verifyToken } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// Sessions against the real test database (npm run test:integration): what happens to a token when
// the user is deleted or changed, and that an expired or forged token never opens anything. The unit
// tests of tests/auth/session.test.ts check the token alone; these check it with the database.

const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };
const DAY = 24 * 60 * 60;

function bearer(token: string): Request {
  return new Request('http://localhost/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
}

const me = (token: string) => meRoute(bearer(token));

async function login(email: string, password = TEST_PASSWORD): Promise<string> {
  const response = await loginRoute(
    new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    }),
  );
  return (await response.json()).token;
}

// A token signed by hand, to build the ones the server would never sign.
function sign(
  claims: { sub?: string; role?: string },
  options: { secret?: string; alg?: string; issuedAt?: number; expiresAt?: number } = {},
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  let jwt = new SignJWT({ ...(claims.role === undefined ? {} : { role: claims.role }) })
    .setProtectedHeader({ alg: options.alg ?? 'HS256' })
    .setIssuedAt(options.issuedAt ?? now)
    .setExpirationTime(options.expiresAt ?? now + 7 * DAY);
  if (claims.sub !== undefined) jwt = jwt.setSubject(claims.sub);
  return jwt.sign(new TextEncoder().encode(options.secret ?? process.env.JWT_SECRET ?? ''));
}

async function expectUnauthenticated(response: Response): Promise<void> {
  expect(response.status).toBe(401);
  expect(await response.json()).toEqual(UNAUTHENTICATED);
  expect(response.headers.get('WWW-Authenticate')).toBe('Bearer');
}

beforeEach(resetDb);
afterAll(disconnectDb);

describe('a user deleted from the database', () => {
  it('can no longer use the token they still hold', async () => {
    const { user } = await createUser();
    const token = await login(user.email);
    expect((await me(token)).status).toBe(200);

    await prisma.user.delete({ where: { id: user.id } });

    await expectUnauthenticated(await me(token));
  });

  it('is the same for a provider, whose profile is deleted with them', async () => {
    const { user } = await createUser({ role: 'PROVIDER' });
    await prisma.providerProfile.create({
      data: {
        userId: user.id,
        bio: 'Plombier',
        phone: user.phone ?? '',
        area: 'Tunis',
        governorate: 'TUNIS',
      },
    });
    const token = await login(user.email);

    await prisma.user.delete({ where: { id: user.id } });

    expect(await prisma.providerProfile.count()).toBe(0);
    await expectUnauthenticated(await me(token));
  });

  it('does not affect the token of another user', async () => {
    const first = await createUser();
    const second = await createUser();
    const secondToken = await login(second.user.email);

    await prisma.user.delete({ where: { id: first.user.id } });

    expect((await me(secondToken)).status).toBe(200);
  });

  it('is refused even with a correctly signed token for an id that never existed', async () => {
    const token = await sign({ sub: 'user-that-never-existed', role: 'CLIENT' });

    await expectUnauthenticated(await me(token));
  });
});

describe('the role comes from the database, not from the token', () => {
  it('shows a new role on /me while the token still says the old one', async () => {
    const { user } = await createUser({ role: 'CLIENT' });
    const token = await login(user.email);
    expect(await verifyToken(token)).toEqual({ userId: user.id, role: 'CLIENT' });

    await prisma.user.update({ where: { id: user.id }, data: { role: 'PROVIDER' } });

    const body = await (await me(token)).json();
    expect(body.user).toMatchObject({ id: user.id, role: 'PROVIDER' });
    expect(await verifyToken(token)).toEqual({ userId: user.id, role: 'CLIENT' });
  });

  it('works in the other direction too (a provider who becomes a client)', async () => {
    const { user } = await createUser({ role: 'PROVIDER' });
    const token = await login(user.email);

    await prisma.user.update({ where: { id: user.id }, data: { role: 'CLIENT' } });

    expect((await (await me(token)).json()).user.role).toBe('CLIENT');
  });

  it('is what requireRole uses: the old token gets the new permissions', async () => {
    const { user } = await createUser({ role: 'CLIENT' });
    const token = await login(user.email);

    const before = await requireRole(bearer(token), 'PROVIDER');
    expect(before).toBeInstanceOf(Response);
    expect((before as Response).status).toBe(403);

    await prisma.user.update({ where: { id: user.id }, data: { role: 'PROVIDER' } });

    const after = await requireRole(bearer(token), 'PROVIDER');
    expect(after).not.toBeInstanceOf(Response);
    const stillClient = await requireRole(bearer(token), 'CLIENT');
    expect((stillClient as Response).status).toBe(403);
  });

  it('ignores the role written in a token: a token that says PROVIDER does not make a provider', async () => {
    const { user } = await createUser({ role: 'CLIENT' });
    const token = await sign({ sub: user.id, role: 'PROVIDER' });

    const body = await (await me(token)).json();

    expect(body.user.role).toBe('CLIENT');
    expect((await requireRole(bearer(token), 'PROVIDER')) as Response).toHaveProperty(
      'status',
      403,
    );
  });
});

describe('an expired token', () => {
  it('lasts 7 days from the login', async () => {
    const { user } = await createUser();
    const token = await login(user.email);

    const { iat, exp } = decodeJwt(token);

    expect(exp! - iat!).toBe(7 * DAY);
  });

  it('is refused, even for a user who still exists', async () => {
    const { user } = await createUser();
    const now = Math.floor(Date.now() / 1000);
    const expired = await sign(
      { sub: user.id, role: 'CLIENT' },
      { issuedAt: now - 8 * DAY, expiresAt: now - DAY },
    );

    await expectUnauthenticated(await me(expired));
  });

  it('is refused one second after its expiry, and accepted one minute before it', async () => {
    const { user } = await createUser();
    const now = Math.floor(Date.now() / 1000);
    const justExpired = await sign(
      { sub: user.id, role: 'CLIENT' },
      { issuedAt: now - 7 * DAY, expiresAt: now - 1 },
    );
    const almostExpired = await sign(
      { sub: user.id, role: 'CLIENT' },
      { issuedAt: now - 7 * DAY + 60, expiresAt: now + 60 },
    );

    await expectUnauthenticated(await me(justExpired));
    expect((await me(almostExpired)).status).toBe(200);
  });
});

describe('a forged token never opens a session', () => {
  async function forgeries(userId: string): Promise<Record<string, string>> {
    const valid = await signToken({ userId, role: 'CLIENT' });
    const [header, payload, signature] = valid.split('.');
    const asProvider = Buffer.from(
      JSON.stringify({ ...decodeJwt(valid), role: 'PROVIDER' }),
    ).toString('base64url');
    const flipped = signature.startsWith('A') ? `B${signature.slice(1)}` : `A${signature.slice(1)}`;
    const noneHeader = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString(
      'base64url',
    );

    return {
      'signed with another secret': await sign(
        { sub: userId, role: 'CLIENT' },
        { secret: 'another-secret-that-is-long-enough-0123456789' },
      ),
      'payload changed to PROVIDER without a new signature': `${header}.${asProvider}.${signature}`,
      'signature changed': `${header}.${payload}.${flipped}`,
      'signature removed': `${header}.${payload}.`,
      'unsigned (alg none)': `${noneHeader}.${payload}.`,
      'HS512 with the right secret': await sign({ sub: userId, role: 'CLIENT' }, { alg: 'HS512' }),
      'without a role': await sign({ sub: userId }),
      'with an unknown role': await sign({ sub: userId, role: 'SUPERUSER' }),
      'without a subject': await sign({ role: 'CLIENT' }),
      'plain text': 'abc',
      'three dots of nothing': '..',
      'three random parts': 'a.b.c',
    };
  }

  it('is refused for an existing user, whatever the forgery', async () => {
    const { user } = await createUser();

    for (const [name, token] of Object.entries(await forgeries(user.id))) {
      const response = await me(token);
      expect(response.status, name).toBe(401);
      expect(await response.json(), name).toEqual(UNAUTHENTICATED);
    }
  });

  it('never returns the data of the user it pretends to be', async () => {
    const { user } = await createUser({ email: 'victim@test.tn' });

    for (const token of Object.values(await forgeries(user.id))) {
      const text = await (await me(token)).text();
      expect(text).not.toContain('victim@test.tn');
      expect(text).not.toContain(user.id);
    }
  });

  it('gives the same answer as having no token at all', async () => {
    const { user } = await createUser();
    const none = await meRoute(new Request('http://localhost/api/auth/me'));
    const forged = await me(await sign({ sub: user.id }, { secret: 'x'.repeat(40) }));

    expect(forged.status).toBe(none.status);
    expect(await forged.json()).toEqual(await none.json());
    expect(forged.headers.get('WWW-Authenticate')).toBe(none.headers.get('WWW-Authenticate'));
  });

  it('control: the same token, correctly signed, is accepted', async () => {
    const { user } = await createUser();

    expect((await me(await signToken({ userId: user.id, role: 'CLIENT' }))).status).toBe(200);
  });
});
