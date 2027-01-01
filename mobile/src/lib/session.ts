import * as SecureStore from 'expo-secure-store';

// The login of the app, without React: where the token and the user are kept, and how they are
// restored when the app starts. The React side is lib/auth.tsx (AuthProvider, useAuth).
//
// Kept in expo-secure-store (the Keychain on iOS, the Keystore on Android), never in AsyncStorage:
//  - the token (the proof of login), and
//  - the safe user ({ id, name, email, phone, role, createdAt, emailVerified }), in a separate key, so the app can
//    show who is logged in at once, even without network. It never contains a password.
// There is no logout route on the server (stateless JWT): logging out only deletes both from here.
// The token lasts 30 days and is renewed at each start (POST /api/auth/refresh): see refreshSession.

export type Role = 'CLIENT' | 'PROVIDER' | 'ADMIN';

// The user object of docs/api-contract.md ("The user object").
export type User = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  createdAt: string;
  // true once the user typed the code that was sent to their email (verify-email). A user that was
  // saved on the phone before this field existed does not have it: the banner that asks for the code
  // is only shown for `false`, and the next refresh from the server (GET /api/auth/me) fills it in.
  emailVerified?: boolean;
};

// `user` is null when only the token is known (the cached user is missing or damaged).
export type Session = { token: string; user: User | null };

export const TOKEN_KEY = 'proxiservice.token';
export const USER_KEY = 'proxiservice.user';

export function isUser(value: unknown): value is User {
  if (typeof value !== 'object' || value === null) return false;
  const user = value as Record<string, unknown>;
  return (
    typeof user.id === 'string' &&
    typeof user.name === 'string' &&
    typeof user.email === 'string' &&
    typeof user.phone === 'string' &&
    (user.role === 'CLIENT' || user.role === 'PROVIDER' || user.role === 'ADMIN') &&
    typeof user.createdAt === 'string' &&
    (user.emailVerified === undefined || typeof user.emailVerified === 'boolean')
  );
}

// The safe fields only: whatever else is in the object is not written to the phone.
function toSafeUser(user: User): User {
  const { id, name, email, phone, role, createdAt, emailVerified } = user;
  return emailVerified === undefined
    ? { id, name, email, phone, role, createdAt }
    : { id, name, email, phone, role, createdAt, emailVerified };
}

export async function saveSession(token: string, user: User): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(toSafeUser(user)));
}

// Used to log out, and when the server says the token is no longer valid.
export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(USER_KEY);
}

// What the phone remembers, or null when nobody is logged in. A cached user that can not be read
// (damaged text, a missing field) is ignored: the token is kept and the next refresh fills it again.
export async function loadStoredSession(): Promise<Session | null> {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  if (!token) return null;

  const stored = await SecureStore.getItemAsync(USER_KEY);
  let user: User | null = null;
  if (stored) {
    try {
      const parsed: unknown = JSON.parse(stored);
      user = isUser(parsed) ? parsed : null;
    } catch {
      user = null;
    }
  }
  return { token, user };
}

// The base URL of the API (mobile/.env, see .env.example), without a trailing slash.
export function getApiUrl(): string | null {
  let url = process.env.EXPO_PUBLIC_API_URL;
  if (!url) return null;
  while (url.endsWith('/')) {
    url = url.slice(0, -1);
  }
  return url;
}

// Asks the server to renew the login (POST /api/auth/refresh) and returns the session to use:
//  - 200: the fresh user and the token of the answer (a new one when the old one is more than 1 day old,
//    valid 30 days), both saved. An answer with no token keeps the token that was sent.
//  - 401: the token is no longer valid (expired after 30 days without use, a password change, or the
//    account was deleted): both are deleted and the answer is null, the app goes back to the login.
//  - anything else (no network, no API url, a 5xx, an answer that is not a user): the session is
//    returned as it was. A server or network problem must not log the client out.
export async function refreshSession(session: Session): Promise<Session | null> {
  const apiUrl = getApiUrl();
  if (!apiUrl) return session;

  try {
    const response = await fetch(`${apiUrl}/api/auth/refresh`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (response.status === 401) {
      await clearSession();
      return null;
    }
    if (!response.ok) return session;

    const body: unknown = await response.json();
    const answer =
      typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
    if (!isUser(answer.user)) return session;

    const token =
      typeof answer.token === 'string' && answer.token !== '' ? answer.token : session.token;
    await saveSession(token, answer.user);
    return { token, user: toSafeUser(answer.user) };
  } catch {
    return session;
  }
}
