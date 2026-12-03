import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { PlaceholderScreen } from '@/components/navigation/PlaceholderScreen';
import { Button, useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { getApiUrl, isUser } from '@/lib/session';
import { useTheme } from '@/lib/theme';

// TEMPORARY (M7, to test the auth context in Expo Go): logs in with the demo client of the seed
// through POST /api/auth/login. Remove it, with the demo account below, when the real login screen
// replaces this placeholder.
async function loginAsDemoClient() {
  const apiUrl = getApiUrl();
  if (!apiUrl) throw new Error('EXPO_PUBLIC_API_URL is not set (mobile/.env)');
  const response = await fetch(`${apiUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'client@proxiservice.tn', password: 'Demo1234' }),
  });
  if (!response.ok) throw new Error(`Login failed (HTTP ${response.status})`);
  const body: { token?: unknown; user?: unknown } = await response.json();
  if (typeof body.token !== 'string' || !isUser(body.user)) throw new Error('Unexpected answer');
  return { token: body.token, user: body.user };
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
      toast.show(error instanceof Error ? error.message : 'Erreur', 'error');
    } finally {
      setBusy(false);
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
          <Button label="UI kit (dev)" variant="secondary" onPress={() => router.push('/ui-kit')} />
        </>
      ) : null}
    </PlaceholderScreen>
  );
}
