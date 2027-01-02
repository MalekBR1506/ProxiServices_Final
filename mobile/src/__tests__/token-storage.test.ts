/// <reference types="node" />
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

import { api, configureApi } from '@/lib/api';
import { clearSession, loadStoredSession, saveSession, TOKEN_KEY, USER_KEY } from '@/lib/session';
import type { User } from '@/lib/session';

// The login token lives only in expo-secure-store (the Keychain on iOS, the Keystore on Android), and a
// refused token logs the person out everywhere (docs: security pass, I13).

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

const SRC = path.join(__dirname, '..');

// The code without its comments: a comment that says "the login is in expo-secure-store" is not a use.
function withoutComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
}

// Every source file of the app (not the tests), as { relative path: text }.
function sourceFiles(dir: string = SRC, found: Record<string, string> = {}) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== '__tests__') sourceFiles(full, found);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      found[path.relative(SRC, full).split(path.sep).join('/')] = withoutComments(
        readFileSync(full, 'utf8'),
      );
    }
  }
  return found;
}

// The only files that may use AsyncStorage, and what for: a preference that is not a secret.
const ASYNC_STORAGE_ALLOWED = ['i18n/storage.ts', 'components/search/useRecentSearches.ts'];

describe('where the app keeps things on the phone', () => {
  const files = sourceFiles();
  const importing = (pattern: RegExp) =>
    Object.entries(files)
      .filter(([, text]) => pattern.test(text))
      .map(([name]) => name)
      .sort();

  it('uses AsyncStorage only for the language and the recent searches', () => {
    expect(importing(/@react-native-async-storage\/async-storage/)).toEqual(
      [...ASYNC_STORAGE_ALLOWED].sort(),
    );
  });

  it('never talks about a token, a password or a session in a file that uses AsyncStorage', () => {
    for (const name of ASYNC_STORAGE_ALLOWED) {
      expect(files[name]).not.toMatch(/token|password|jwt|bearer|session|signIn/i);
    }
  });

  it('keeps the token only in expo-secure-store, in lib/session.ts', () => {
    // lib/welcome.ts also uses it, for a flag ("the welcome slides were seen"), not for a secret.
    const allowed = new Set(['lib/session.ts', 'lib/welcome.ts']);
    const users = importing(/expo-secure-store/);
    expect(users).toContain('lib/session.ts');
    expect(users.filter((name) => !allowed.has(name))).toEqual([]);
    expect(files['lib/session.ts']).not.toMatch(/async-storage/i);
    // The key of the token is only used by the file that writes it.
    expect(importing(/\bTOKEN_KEY\b/)).toEqual(['lib/session.ts']);
  });

  it('has no other place to put a token (web storage, MMKV, files, SQLite)', () => {
    expect(
      importing(/localStorage|sessionStorage|react-native-mmkv|expo-file-system|expo-sqlite/),
    ).toEqual([]);
  });
});

describe('a refused token logs the person out', () => {
  const user: User = {
    id: 'user-1',
    name: 'Amine Gharbi',
    email: 'client@proxiservice.tn',
    phone: '+21622123456',
    role: 'CLIENT',
    createdAt: '2026-12-01T10:00:00.000Z',
  };
  const fetchMock = jest.fn();
  const unauthenticated = { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } };

  function answer(status: number, body: unknown) {
    fetchMock.mockResolvedValue({
      status,
      ok: status >= 200 && status < 300,
      text: async () => JSON.stringify(body),
    });
  }

  // What lib/auth.tsx does: the client reads the token of the session and, when the server refuses it,
  // the session is cleared (memory and the secure store).
  let memoryToken: string | null;
  beforeEach(async () => {
    mockStore.clear();
    fetchMock.mockReset();
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    process.env.EXPO_PUBLIC_API_URL = 'http://192.168.1.20:3000';
    await saveSession('old-token', user);
    memoryToken = 'old-token';
    configureApi({
      getToken: () => memoryToken,
      onUnauthorized: () => {
        memoryToken = null;
        void clearSession();
      },
    });
  });

  afterAll(() => {
    delete process.env.EXPO_PUBLIC_API_URL;
    configureApi(null);
  });

  it('deletes the token and the cached user from the phone on a 401 of any call', async () => {
    answer(401, unauthenticated);

    await expect(api.get('/api/bookings')).rejects.toMatchObject({ status: 401 });
    await Promise.resolve();

    expect(memoryToken).toBeNull();
    expect(mockStore.has(TOKEN_KEY)).toBe(false);
    expect(mockStore.has(USER_KEY)).toBe(false);
    expect(await loadStoredSession()).toBeNull();
  });

  it('sent the old token, and the next call sends none', async () => {
    answer(401, unauthenticated);
    await expect(api.get('/api/bookings')).rejects.toBeDefined();
    await Promise.resolve();
    answer(200, { items: [] });
    await api.get('/api/bookings');

    const [first, second] = fetchMock.mock.calls.map((call) => call[1].headers);
    expect(first.Authorization).toBe('Bearer old-token');
    expect(second.Authorization).toBeUndefined();
  });

  it('keeps the login on a server error or a 403', async () => {
    answer(500, { error: { code: 'INTERNAL_ERROR', message: 'Oops.' } });
    await expect(api.get('/api/bookings')).rejects.toBeDefined();
    answer(403, { error: { code: 'FORBIDDEN', message: 'No.' } });
    await expect(api.get('/api/admin/stats')).rejects.toBeDefined();
    await Promise.resolve();

    expect(memoryToken).toBe('old-token');
    expect(mockStore.get(TOKEN_KEY)).toBe('old-token');
  });
});
