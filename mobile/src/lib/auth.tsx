import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { configureApi } from './api';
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
//  - updateUser(changes): after a change of the account (the profile photo), keeps the same login.
// The storage and the refresh are in lib/session.ts. The API client (lib/api.ts) gets the token from
// here, and signs the user out when the server refuses it.
type AuthValue = {
  user: User | null;
  token: string | null;
  loading: boolean;
  signIn: (token: string, user: User) => Promise<void>;
  signOut: () => Promise<void>;
  updateUser: (changes: Partial<Omit<User, 'id' | 'role'>>) => Promise<void>;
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
  // The current token, for the API client: always up to date, even between two renders.
  const tokenRef = useRef<string | null>(null);

  function applySession(next: Session | null) {
    tokenRef.current = next?.token ?? null;
    setSession(next);
  }

  useEffect(() => {
    const startVersion = version.current;
    const isCurrent = () => version.current === startVersion;

    async function restore() {
      const stored = await loadStoredSession().catch(() => null);
      if (!isCurrent()) return;
      applySession(stored);
      setLoading(false);
      if (!stored) return;

      const fresh = await refreshSession(stored);
      if (isCurrent()) applySession(fresh);
    }
    restore();
  }, []);

  async function signIn(token: string, user: User) {
    version.current += 1;
    applySession({ token, user });
    setLoading(false);
    try {
      await saveSession(token, user);
    } catch {
      // The phone could not store it: the client stays logged in until the app is closed.
    }
  }

  async function signOut() {
    version.current += 1;
    applySession(null);
    setLoading(false);
    try {
      await clearSession();
    } catch {
      // Nothing to do: the state is already cleared.
    }
  }

  async function updateUser(changes: Partial<Omit<User, 'id' | 'role'>>) {
    const current = session;
    if (!current?.user) return;
    const user = { ...current.user, ...changes };
    applySession({ token: current.token, user });
    try {
      await saveSession(current.token, user);
    } catch {
      // Not stored: the next refresh from the server brings it back.
    }
  }

  // Connects the API client to the login. A layout effect runs before the effects of the screens, so
  // a screen that calls the API as soon as it opens already finds it connected.
  useLayoutEffect(() => {
    configureApi({ getToken: () => tokenRef.current, onUnauthorized: () => void signOut() });
    return () => configureApi(null);
  });

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        token: session?.token ?? null,
        loading,
        signIn,
        signOut,
        updateUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
