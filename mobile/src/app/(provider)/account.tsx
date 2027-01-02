import { RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ChangePhotoButton } from '@/components/account/ChangePhotoButton';
import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { AccountSection } from '@/components/auth/AccountSection';
import { NotificationSettingsRow } from '@/components/notifications/NotificationSettingsRow';
import { ProfileSection } from '@/components/provider/ProfileSection';
import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { PauseSwitch } from '@/components/provider/PauseSwitch';
import { LanguagePicker } from '@/components/profile/LanguagePicker';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Profil tab of a provider (the file is account.tsx, the tab title is "Profil"): the profile of the
// provider from GET /api/provider/profile, "Changer la photo", then the logout. The name and the delegation are in the
// profile card, so the plain name and e-mail card of AccountSection is hidden. Pulling the screen down
// reloads the profile quietly. "Disponible / En pause" is at the top.
export default function AccountScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useProviderProfile({ refreshOnFocus: true });
  return (
    <Screen
      tabBar
      refreshControl={
        <RefreshControl
          refreshing={profile.refreshing}
          onRefresh={profile.refresh}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <PauseSwitch />
      <AccountSection identity={false}>
        <ProfileSection profile={profile} />
        <ChangePhotoButton />
        <NotificationSettingsRow />
      </AccountSection>
      <LanguagePicker />
      <DeleteAccountRow />
    </Screen>
  );
}
