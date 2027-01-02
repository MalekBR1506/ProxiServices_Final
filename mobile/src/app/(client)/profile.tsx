import { useRouter } from 'expo-router';

import { ChangePhotoButton } from '@/components/account/ChangePhotoButton';
import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { AccountSection } from '@/components/auth/AccountSection';
import { LanguagePicker } from '@/components/profile/LanguagePicker';
import { FavouritesRow } from '@/components/favourites/FavouritesRow';
import { NotificationSettingsRow } from '@/components/notifications/NotificationSettingsRow';
import { Button, Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Profil tab of a client: who is logged in, "Changer la photo" and the logout, then the "Mes favoris" row. The rest of the
// profile is built in its own task.
export default function ProfileScreen() {
  const router = useRouter();
  const { spacing } = useTheme();

  return (
    <Screen tabBar contentStyle={{ gap: spacing.lg }}>
      <AccountSection>
        <ChangePhotoButton />
      </AccountSection>
      <FavouritesRow />
      <NotificationSettingsRow />
      <LanguagePicker />
      {/* Developer shortcut: not in production builds. */}
      {__DEV__ ? (
        <Button label="UI kit (dev)" variant="secondary" onPress={() => router.push('/ui-kit')} />
      ) : null}
      <DeleteAccountRow />
    </Screen>
  );
}
