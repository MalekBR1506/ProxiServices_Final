import { useState } from 'react';
import { Text } from 'react-native';

import { Button, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isUser } from '@/lib/session';
import { useTheme } from '@/lib/theme';

// TEMPORARY (M7): developer tools to test the login, the API client and the redirect by role in Expo
// Go: sign in as a demo account of the seed, sign out, and two API calls. Not in production builds.
// Remove this file, and its three uses, when the real login screen (Imen's I2) is merged.
const DEMO_ACCOUNTS = {
  client: 'client@proxiservice.tn',
  provider: 'provider@proxiservice.tn',
  admin: 'admin@proxiservice.tn',
} as const;
const DEMO_PASSWORD = 'Demo1234';

async function login(email: string) {
  const body = await api.post<{ token?: unknown; user?: unknown }>('/api/auth/login', {
    email,
    password: DEMO_PASSWORD,
  });
  if (typeof body.token !== 'string' || !isUser(body.user)) throw new Error('Unexpected answer');
  return { token: body.token, user: body.user };
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const base = `${error.code} (HTTP ${error.status})`;
    return error.url ? `${base} ${error.url}` : base;
  }
  return error instanceof Error ? error.message : 'Erreur';
}

function Panel() {
  const toast = useToast();
  const { colors, typography } = useTheme();
  const { user, loading, signIn, signOut } = useAuth();
  const [busy, setBusy] = useState<keyof typeof DEMO_ACCOUNTS | null>(null);

  async function signInAs(account: keyof typeof DEMO_ACCOUNTS) {
    setBusy(account);
    try {
      const session = await login(DEMO_ACCOUNTS[account]);
      await signIn(session.token, session.user);
      toast.show('Connecté', 'success');
    } catch (error) {
      toast.show(describeError(error), 'error');
    } finally {
      setBusy(null);
    }
  }

  async function call(path: string) {
    try {
      const body = await api.get(path);
      toast.show(JSON.stringify(body).slice(0, 120), 'success');
    } catch (error) {
      toast.show(describeError(error), 'error');
    }
  }

  return (
    <>
      <Text style={[typography.body, { color: colors.text }]}>
        {loading
          ? 'Auth (dev) : chargement…'
          : user
            ? `Auth (dev) : ${user.name} (${user.role})`
            : 'Auth (dev) : non connecté'}
      </Text>
      {user ? (
        <Button label="Sign out (dev)" variant="secondary" onPress={() => signOut()} />
      ) : (
        <>
          <Button
            label="Sign in as demo client (dev)"
            variant="secondary"
            loading={busy === 'client'}
            disabled={loading || busy !== null}
            onPress={() => signInAs('client')}
          />
          <Button
            label="Sign in as demo provider (dev)"
            variant="secondary"
            loading={busy === 'provider'}
            disabled={loading || busy !== null}
            onPress={() => signInAs('provider')}
          />
          <Button
            label="Sign in as demo admin (dev)"
            variant="secondary"
            loading={busy === 'admin'}
            disabled={loading || busy !== null}
            onPress={() => signInAs('admin')}
          />
        </>
      )}
      <Button
        label="api.get /api/health (dev)"
        variant="secondary"
        onPress={() => call('/api/health')}
      />
      <Button
        label="api.get /api/auth/me (dev)"
        variant="secondary"
        onPress={() => call('/api/auth/me')}
      />
    </>
  );
}

export function DevAuthPanel() {
  return __DEV__ ? <Panel /> : null;
}
