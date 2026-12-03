import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { Button, useToast } from '@/components/ui';
import { api, ApiError } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { isUser } from '@/lib/session';
import { useTheme } from '@/lib/theme';

// TEMPORARY (M7, to test the auth and the API client in Expo Go): the dev buttons below. Remove them,
// with the demo account, when the real login screen replaces this placeholder.
async function loginAsDemoClient() {
  const body = await api.post<{ token?: unknown; user?: unknown }>('/api/auth/login', {
    email: 'client@proxiservice.tn',
    password: 'Demo1234',
  });
  if (typeof body.token !== 'string' || !isUser(body.user)) throw new Error('Unexpected answer');
  return { token: body.token, user: body.user };
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) return `${error.code} (HTTP ${error.status})`;
  return error instanceof Error ? error.message : 'Erreur';
}

export default function ProfileScreen() {
  const router = useRouter();
  const toast = useToast();
  const { colors, typography } = useTheme();
  const { user, loading, signIn, signOut } = useAuth();
  const [busy, setBusy] = useState(false);

  async function onSignIn() {
    setBusy(true);
    try {
      const { token, user: loggedIn } = await loginAsDemoClient();
      await signIn(token, loggedIn);
      toast.show('Connecté', 'success');
    } catch (error) {
      toast.show(describeError(error), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function onCall(path: string) {
    try {
      const body = await api.get(path);
      toast.show(JSON.stringify(body).slice(0, 120), 'success');
    } catch (error) {
      toast.show(describeError(error), 'error');
    }
  }

  return (
    <PlaceholderScreen title="Profil">
      {/* Developer shortcuts: not in production builds. */}
      {__DEV__ ? (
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
            <Button
              label="Sign in as demo client (dev)"
              variant="secondary"
              loading={busy}
              disabled={loading}
              onPress={onSignIn}
            />
          )}
          <Button
            label="api.get /api/health (dev)"
            variant="secondary"
            onPress={() => onCall('/api/health')}
          />
          <Button
            label="api.get /api/auth/me (dev)"
            variant="secondary"
            onPress={() => onCall('/api/auth/me')}
          />
          <Button label="UI kit (dev)" variant="secondary" onPress={() => router.push('/ui-kit')} />
        </>
      ) : null}
    </PlaceholderScreen>
  );
}
