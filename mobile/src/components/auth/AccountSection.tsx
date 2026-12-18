import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Text, View } from 'react-native';

import { Avatar, Button, Card, Sheet } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useTheme } from '@/lib/theme';

import { authStrings, changeStrings } from './strings';
import { VerifyEmailBanner } from './VerifyEmailBanner';

// Top of the Profil tab of a client and of the Compte tab of a provider: who is logged in (name and
// email) and the "Se déconnecter" button, which asks for a confirmation first. There is no logout
// route on the server: signOut() deletes the token and the user from the phone, then the root layout
// (lib/auth-routes.ts) closes the tabs and opens the login.
// `title` is the heading of the tab: "Profil" for a client and a provider, "Résumé" for an admin.
// `children` are shown between who is logged in and the logout button (the provider profile).
// `identity` false hides the name and e-mail card, when the children already show them.
export function AccountSection({
  title = authStrings.profileTitle,
  children,
  identity = true,
}: Readonly<{ title?: string; children?: ReactNode; identity?: boolean }>) {
  const { colors, typography, spacing, auth } = useTheme();
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const confirm = async () => {
    setBusy(true);
    await signOut();
    // The screen is gone after signOut; this only matters if the sign out did not leave the tabs.
    setBusy(false);
    setConfirming(false);
  };

  return (
    <View style={{ gap: spacing.lg }}>
      <Text accessibilityRole="header" style={[typography.title, { color: colors.text }]}>
        {title}
      </Text>

      {user && identity ? (
        <Card>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={user.name} size="lg" />
            <View style={{ flex: 1, gap: auth.titleGap / 2 }}>
              <Text numberOfLines={1} style={[typography.heading, { color: colors.text }]}>
                {user.name}
              </Text>
              <Text numberOfLines={1} style={[typography.small, { color: colors.textMuted }]}>
                {user.email}
              </Text>
            </View>
          </View>
        </Card>
      ) : null}

      {/* Only while the email is not verified. A user who did not verify can still use the app. */}
      <VerifyEmailBanner />

      {children}

      {user && user.role !== 'ADMIN' ? (
        <Button
          label={changeStrings.link}
          variant="secondary"
          icon="lock"
          onPress={() => router.push('/change-password')}
        />
      ) : null}

      <Button
        label={authStrings.logout}
        variant="secondary"
        arrow={false}
        icon="log-out"
        onPress={() => setConfirming(true)}
      />

      <Sheet
        visible={confirming}
        onClose={() => (busy ? undefined : setConfirming(false))}
        title={authStrings.logoutTitle}
        closeLabel={authStrings.close}
      >
        <View style={{ gap: spacing.md }}>
          <Text style={[typography.body, { color: colors.textMuted }]}>
            {authStrings.logoutText}
          </Text>
          <Button label={authStrings.logout} loading={busy} onPress={confirm} />
          <Button
            label={authStrings.logoutCancel}
            variant="ghost"
            disabled={busy}
            onPress={() => setConfirming(false)}
          />
        </View>
      </Sheet>
    </View>
  );
}
