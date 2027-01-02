import { RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { AccountSection } from '@/components/auth/AccountSection';
import { ProfileSection } from '@/components/provider/ProfileSection';
import { ShareLinkCard } from '@/components/provider/ShareLinkCard';
import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { LanguagePicker } from '@/components/profile/LanguagePicker';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Profil tab of a provider (the file is account.tsx, the tab title is "Profil"): the profile of the
// provider from GET /api/provider/profile, then the logout, then "Mon lien" (R34). The name and the delegation are in the
// profile card, so the plain name and e-mail card of AccountSection is hidden. Pulling the screen down
// reloads the profile quietly.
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
      <AccountSection identity={false}>
        <ProfileSection profile={profile} />
      </AccountSection>
      <ShareLinkCard />
      <LanguagePicker />
      <DeleteAccountRow />
    </Screen>
  );
}
