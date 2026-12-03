import { createContext, type ReactNode, useContext, useEffect, useRef, useState } from 'react';

import {
  clearSession,
  loadStoredSession,
  refreshSession,
  saveSession,
  type Session,
  type User,
} from './session';

// Who is logged in, for the whole app:  const { user, token, loading, signIn, signOut } = useAuth();
//  - loading: true only while the phone reads what it remembers (a few milliseconds). After that,
//    `user` is the cached user at once, and it is refreshed from the server in the background.
//  - signIn(token, user): after a successful login or register (the answer of the API).
//  - signOut(): deletes the token and the user from the phone. There is no logout route on the server.
// The storage and the refresh are in lib/session.ts.
type AuthValue = {
  user: User | null;
  token: string | null;
  loading: boolean;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

export function useAuth(): AuthValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}

export function AuthProvider({ children }: Readonly<{ children: ReactNode }>) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  // Goes up at each sign in and sign out. A start-up read or refresh that finishes after one of them
  // is out of date and must not bring the old session back.
  const version = useRef(0);

  useEffect(() => {
    const startVersion = version.current;
    const isCurrent = () => version.current === startVersion;

    async function restore() {
      const stored = await loadStoredSession().catch(() => null);
      if (!isCurrent()) return;
      setSession(stored);
      setLoading(false);
      if (!stored) return;

      const fresh = await refreshSession(stored);
      if (isCurrent()) setSession(fresh);
    }
    restore();
  }, []);

  async function signIn(token: string, user: User) {
    version.current += 1;
    setSession({ token, user });
    setLoading(false);
    try {
      await saveSession(token, user);
    } catch {
      // The phone could not store it: the client stays logged in until the app is closed.
    }
  }

  async function signOut() {
    version.current += 1;
    setSession(null);
    setLoading(false);
    try {
      await clearSession();
    } catch {
      // Nothing to do: the state is already cleared.
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        token: session?.token ?? null,
        loading,
        signIn,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
