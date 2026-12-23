import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as loginRoute } from '@/app/api/auth/login/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { POST as registerRoute } from '@/app/api/auth/register/route';
import { verifyToken } from '@/lib/auth';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// Login and logout against the real test database (npm run test:integration), with the real route
// handlers one after the other, as the app uses them. The unit tests of tests/auth/login-route.test.ts
// cover the logic with a fake database; these follow a user from register to /me.
//
// There is no logout route: logging out only deletes the token on the phone (docs/api-contract.md).
// What logging out relies on is that a request without a token is refused, tested at the end.

// The safe fields of the user, and emailVerified (a boolean: the date of the verification never leaves).
const SAFE_USER_FIELDS = ['createdAt', 'email', 'emailVerified', 'id', 'name', 'phone', 'role'];

const INVALID_CREDENTIALS = {
  error: { code: 'INVALID_CREDENTIALS', message: 'Wrong email or password.' },
};
const UNAUTHENTICATED = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

function post(route: (request: Request) => Promise<Response>, path: string, body: unknown) {
  return route(
    new Request(`http://localhost/api/auth/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

const register = (body: unknown) => post(registerRoute, 'register', body);
const login = (email: string, password: string) => post(loginRoute, 'login', { email, password });

function me(authorization?: string): Promise<Response> {
  return meRoute(
    new Request('http://localhost/api/auth/me', {
      headers: authorization === undefined ? {} : { Authorization: authorization },
    }),
  );
}

const newAccount = (role: 'CLIENT' | 'PROVIDER') => ({
  name: 'Imen Test',
  email: `${role.toLowerCase()}@test.tn`,
  phone: '22123456',
  password: 'Secret1234',
  role,
});

beforeEach(resetDb);
afterAll(disconnectDb);

describe.each(['CLIENT', 'PROVIDER'] as const)('a %s registers, then logs in', (role) => {
  it('gets a token that works on /me and returns the same user', async () => {
    const account = newAccount(role);
    const registered = await (await register(account)).json();

    const response = await login(account.email, account.password);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Object.keys(body.user).sort()).toEqual(SAFE_USER_FIELDS);
    expect(body.user).toEqual(registered.user);
    expect(await verifyToken(body.token)).toEqual({ userId: registered.user.id, role });

    const current = await me(`Bearer ${body.token}`);
    expect(current.status).toBe(200);
    expect(await current.json()).toEqual({ user: registered.user });
  });
});

describe('login', () => {
  it('accepts a user created by createUser, with the email in any case and with spaces', async () => {
    const { user } = await createUser({ email: 'sami@test.tn', role: 'PROVIDER' });

    const response = await login('  SAMI@Test.tn ', TEST_PASSWORD);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.user).toMatchObject({ id: user.id, email: 'sami@test.tn', role: 'PROVIDER' });
  });

  it('never returns the hash or the password', async () => {
    const { user, password } = await createUser();

    const text = await (await login(user.email, password)).text();

    expect(text).not.toContain(user.passwordHash);
    expect(text).not.toContain(password);
    expect(text.toLowerCase()).not.toContain('passwordhash');
  });

  it('gives a new working token at each login, the old one keeps working too', async () => {
    const { user, password } = await createUser();

    const first = (await (await login(user.email, password)).json()).token;
    const second = (await (await login(user.email, password)).json()).token;

    expect((await me(`Bearer ${first}`)).status).toBe(200);
    expect((await me(`Bearer ${second}`)).status).toBe(200);
  });
});

describe('a wrong password and an unknown email: the same 401 INVALID_CREDENTIALS', () => {
  it('has the same status, body and headers, and gives no token', async () => {
    const { user } = await createUser();

    const wrongPassword = await login(user.email, 'Wrong1234');
    const unknownEmail = await login('nobody@test.tn', 'Wrong1234');

    for (const response of [wrongPassword, unknownEmail]) {
      expect(response.status).toBe(401);
    }
    const [wrongBody, unknownBody] = [await wrongPassword.json(), await unknownEmail.json()];
    expect(wrongBody).toEqual(INVALID_CREDENTIALS);
    expect(unknownBody).toEqual(wrongBody);
    expect(wrongBody).not.toHaveProperty('token');
    expect(wrongPassword.headers.get('Cache-Control')).toBe('no-store');
    expect(unknownEmail.headers.get('Cache-Control')).toBe(
      wrongPassword.headers.get('Cache-Control'),
    );
    expect(unknownEmail.headers.get('Content-Type')).toBe(
      wrongPassword.headers.get('Content-Type'),
    );
  });

  it.each([
    ['another case', TEST_PASSWORD.toLowerCase()],
    ['a trailing space', `${TEST_PASSWORD} `],
    ['only the start', TEST_PASSWORD.slice(0, 4)],
  ])('refuses the real password with %s', async (_label, password) => {
    const { user } = await createUser();

    const response = await login(user.email, password);

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(INVALID_CREDENTIALS);
  });

  it('does not reveal an account through the password of another one', async () => {
    await createUser({ email: 'a@test.tn', password: 'Alpha1234' });
    await createUser({ email: 'b@test.tn', password: 'Bravo1234' });

    const crossed = await login('a@test.tn', 'Bravo1234');

    expect(crossed.status).toBe(401);
    expect(await crossed.json()).toEqual(INVALID_CREDENTIALS);
  });
});

describe('logout is client-side: a request without a token is refused', () => {
  it('answers 401 UNAUTHENTICATED on /me without an Authorization header', async () => {
    await createUser();

    const response = await me();

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual(UNAUTHENTICATED);
    expect(response.headers.get('WWW-Authenticate')).toBe('Bearer');
  });

  it('gives the same answer for an empty or a malformed header', async () => {
    for (const header of ['', 'Bearer', 'Bearer ', 'Basic abc', 'token-without-scheme']) {
      const response = await me(header);

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual(UNAUTHENTICATED);
    }
  });

  it('works again after a new login (what the app does after a logout)', async () => {
    const { user, password } = await createUser();
    const { token } = await (await login(user.email, password)).json();
    expect((await me(`Bearer ${token}`)).status).toBe(200);

    // Logging out = the app forgets the token: its next request has no Authorization header.
    expect((await me()).status).toBe(401);

    const again = await (await login(user.email, password)).json();
    expect((await me(`Bearer ${again.token}`)).status).toBe(200);
  });
});
