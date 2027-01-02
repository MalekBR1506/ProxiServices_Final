import { useRouter } from 'expo-router';

import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { AccountSection } from '@/components/auth/AccountSection';
import { LanguagePicker } from '@/components/profile/LanguagePicker';
import { FavouritesRow } from '@/components/favourites/FavouritesRow';
import { NotificationSettingsRow } from '@/components/notifications/NotificationSettingsRow';
import { Button, Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Profil tab of a client: who is logged in and the logout, then the "Mes favoris" row. The rest of the
// profile is built in its own task.
export default function ProfileScreen() {
  const router = useRouter();
  const { spacing } = useTheme();

  return (
    <Screen tabBar contentStyle={{ gap: spacing.lg }}>
      <AccountSection />
      <FavouritesRow />
      <NotificationSettingsRow />
      <LanguagePicker />
      {/* Developer shortcuts: not in production builds. */}
      {__DEV__ ? (
        <Button label="UI kit (dev)" variant="secondary" onPress={() => router.push('/ui-kit')} />
      ) : null}
      {/* Temporary: remove it when the Home button of the assistant is wired (Rania's Home). */}
      {__DEV__ ? (
        <Button label="Assistant (dev)" variant="secondary" onPress={() => router.push('/chat')} />
      ) : null}
      <DeleteAccountRow />
    </Screen>
  );
}
