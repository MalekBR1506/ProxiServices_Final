import {
  clearSession,
  getApiUrl,
  isUser,
  loadStoredSession,
  refreshSession,
  saveSession,
  TOKEN_KEY,
  USER_KEY,
  type User,
} from '@/lib/session';

// expo-secure-store replaced by a Map: same functions, nothing is written to a phone.
const mockStore = new Map<string, string>();
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(async (key: string) => mockStore.get(key) ?? null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockStore.delete(key);
  }),
}));

const API = 'http://192.168.1.20:3000';
const user: User = {
  id: 'user-1',
  name: 'Amine Gharbi',
  email: 'client@proxiservice.tn',
  phone: '+21622123456',
  role: 'CLIENT',
  createdAt: '2026-12-01T10:00:00.000Z',
};
const freshUser: User = { ...user, name: 'Amine G.' };

const fetchMock = jest.fn();

function answer(status: number, body: unknown = {}) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
  });
}

beforeEach(() => {
  mockStore.clear();
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
});

describe('saveSession and loadStoredSession', () => {
  it('keeps the token and the user in two separate keys of the secure store', async () => {
    await saveSession('token-123', user);

    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(user);
    expect(TOKEN_KEY).not.toBe(USER_KEY);
  });

  it('gives back what was saved', async () => {
    await saveSession('token-123', user);

    expect(await loadStoredSession()).toEqual({ token: 'token-123', user });
  });

  it('gives null when nobody is logged in', async () => {
    expect(await loadStoredSession()).toBeNull();
  });

  it('gives null when only a user is stored: without a token nobody is logged in', async () => {
    mockStore.set(USER_KEY, JSON.stringify(user));

    expect(await loadStoredSession()).toBeNull();
  });

  it('keeps the token when the cached user is missing', async () => {
    mockStore.set(TOKEN_KEY, 'token-123');

    expect(await loadStoredSession()).toEqual({ token: 'token-123', user: null });
  });

  it.each([
    ['damaged text', '{oops'],
    ['not an object', '"text"'],
    ['a missing field', JSON.stringify({ id: 'user-1', name: 'Amine' })],
    ['an unknown role', JSON.stringify({ ...user, role: 'SUPERUSER' })],
  ])('keeps the token and ignores a cached user with %s', async (_label, cached) => {
    mockStore.set(TOKEN_KEY, 'token-123');
    mockStore.set(USER_KEY, cached);

    expect(await loadStoredSession()).toEqual({ token: 'token-123', user: null });
  });

  it('only writes the six safe fields of the user', async () => {
    await saveSession('token-123', {
      ...user,
      passwordHash: 'must-not-be-stored',
    } as unknown as User);

    expect(Object.keys(JSON.parse(mockStore.get(USER_KEY) as string)).sort()).toEqual(
      ['createdAt', 'email', 'id', 'name', 'phone', 'role'].sort(),
    );
  });
});

describe('emailVerified of the user', () => {
  it('is kept on the phone when the server sent it, and the safe fields only', async () => {
    await saveSession('token-123', {
      ...user,
      emailVerified: false,
      passwordHash: 'must-not-be-stored',
    } as unknown as User);

    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual({
      ...user,
      emailVerified: false,
    });
  });

  it('is not invented for a user that comes without it (saved before the field existed)', async () => {
    await saveSession('token-123', user);

    expect(JSON.parse(mockStore.get(USER_KEY) as string)).not.toHaveProperty('emailVerified');
    expect((await loadStoredSession())?.user).toEqual(user);
  });

  it('is accepted as true, as false or missing, and refused as anything else', () => {
    expect(isUser({ ...user, emailVerified: true })).toBe(true);
    expect(isUser({ ...user, emailVerified: false })).toBe(true);
    expect(isUser(user)).toBe(true);
    for (const bad of ['true', 1, null, {}]) {
      expect(isUser({ ...user, emailVerified: bad })).toBe(false);
    }
  });

  it('is replaced by the one of the server at the refresh', async () => {
    mockStore.set(TOKEN_KEY, 'token-123');
    mockStore.set(USER_KEY, JSON.stringify(user)); // an old cache: no emailVerified
    answer(200, { user: { ...user, emailVerified: false } });

    const fresh = await refreshSession({ token: 'token-123', user });

    expect(fresh?.user?.emailVerified).toBe(false);
    expect(JSON.parse(mockStore.get(USER_KEY) as string).emailVerified).toBe(false);
  });
});

describe('clearSession', () => {
  it('deletes the token and the user', async () => {
    await saveSession('token-123', user);

    await clearSession();

    expect(mockStore.size).toBe(0);
    expect(await loadStoredSession()).toBeNull();
  });

  it('does not fail when there is nothing to delete', async () => {
    await expect(clearSession()).resolves.toBeUndefined();
  });
});

describe('refreshSession', () => {
  const session = { token: 'token-123', user };

  it('asks POST /api/auth/refresh with the Bearer token', async () => {
    answer(200, { user: freshUser });

    await refreshSession(session);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(`${API}/api/auth/refresh`, {
      method: 'POST',
      headers: { Authorization: 'Bearer token-123' },
    });
  });

  it('saves the new token of the answer, and the old one is gone', async () => {
    await saveSession('token-123', user);
    answer(200, { token: 'token-456', user: freshUser, renewed: true });

    const result = await refreshSession(session);

    expect(result).toEqual({ token: 'token-456', user: freshUser });
    expect(mockStore.get(TOKEN_KEY)).toBe('token-456');
    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(freshUser);
  });

  it('keeps the same token when the server gives it back (renewed: false)', async () => {
    await saveSession('token-123', user);
    answer(200, { token: 'token-123', user, renewed: false });

    expect(await refreshSession(session)).toEqual({ token: 'token-123', user });
    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
  });

  it.each([
    ['an empty token', ''],
    ['a token that is not text', 42],
  ])('keeps the old token for %s in the answer', async (_label, token) => {
    await saveSession('token-123', user);
    answer(200, { token, user });

    expect((await refreshSession(session))?.token).toBe('token-123');
    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
  });

  it('logs out on 401 (30 days without use, or a password change) and keeps the session offline', async () => {
    await saveSession('token-123', user);
    answer(401, { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } });
    expect(await refreshSession(session)).toBeNull();
    expect(mockStore.size).toBe(0);

    await saveSession('token-123', user);
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));
    expect(await refreshSession(session)).toEqual(session);
    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
  });

  it('returns the fresh user and saves it in the cache (200)', async () => {
    await saveSession('token-123', user);
    answer(200, { user: freshUser });

    const result = await refreshSession(session);

    expect(result).toEqual({ token: 'token-123', user: freshUser });
    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(freshUser);
    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
  });

  it('fills the user when only the token was known', async () => {
    mockStore.set(TOKEN_KEY, 'token-123');
    answer(200, { user });

    const result = await refreshSession({ token: 'token-123', user: null });

    expect(result).toEqual({ token: 'token-123', user });
    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(user);
  });

  it('deletes the token and the cached user, and returns null, on 401', async () => {
    await saveSession('token-123', user);
    answer(401, { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } });

    const result = await refreshSession(session);

    expect(result).toBeNull();
    expect(mockStore.size).toBe(0);
  });

  it('works offline: with no network it returns the cached user and keeps both', async () => {
    await saveSession('token-123', user);
    fetchMock.mockRejectedValue(new TypeError('Network request failed'));

    const result = await refreshSession((await loadStoredSession())!);

    expect(result).toEqual({ token: 'token-123', user });
    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(user);
  });

  it.each([500, 502, 503, 404, 403])(
    'keeps the session and the cache when the server answers %s',
    async (status) => {
      await saveSession('token-123', user);
      answer(status);

      const result = await refreshSession(session);

      expect(result).toEqual(session);
      expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
      expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(user);
    },
  );

  it.each([
    ['no user', {}],
    ['a user without a role', { user: { ...user, role: undefined } }],
    ['text', 'hello'],
    ['null', null],
  ])('keeps the session when a 200 answer has %s', async (_label, body) => {
    await saveSession('token-123', user);
    answer(200, body);

    expect(await refreshSession(session)).toEqual(session);
    expect(JSON.parse(mockStore.get(USER_KEY) as string)).toEqual(user);
  });

  it('keeps the session when the answer is not JSON', async () => {
    await saveSession('token-123', user);
    fetchMock.mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError('Unexpected token');
      },
    });

    expect(await refreshSession(session)).toEqual(session);
  });

  it('does not call the network when there is no API url, and keeps the session', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    await saveSession('token-123', user);

    expect(await refreshSession(session)).toEqual(session);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(mockStore.get(TOKEN_KEY)).toBe('token-123');
  });

  it('accepts an API url with a trailing slash', async () => {
    process.env.EXPO_PUBLIC_API_URL = `${API}//`;
    answer(200, { user });

    await refreshSession(session);

    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/auth/refresh`);
  });
});

describe('getApiUrl and isUser', () => {
  it('gives the url without trailing slashes, or null when it is not set', () => {
    process.env.EXPO_PUBLIC_API_URL = `${API}/`;
    expect(getApiUrl()).toBe(API);

    delete process.env.EXPO_PUBLIC_API_URL;
    expect(getApiUrl()).toBeNull();
  });

  it('accepts a client, a provider and an admin, and refuses anything else', () => {
    expect(isUser(user)).toBe(true);
    expect(isUser({ ...user, role: 'PROVIDER' })).toBe(true);
    expect(isUser({ ...user, role: 'ADMIN' })).toBe(true);
    expect(isUser({ ...user, role: 'SUPERUSER' })).toBe(false);
    expect(isUser({ ...user, role: 'admin' })).toBe(false); // case counts
    expect(isUser({ ...user, id: 42 })).toBe(false);
    expect(isUser(null)).toBe(false);
    expect(isUser('user')).toBe(false);
  });
});
