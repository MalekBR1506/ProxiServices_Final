import { RefreshControl } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { AccountSection } from '@/components/auth/AccountSection';
import { NotificationSettingsRow } from '@/components/notifications/NotificationSettingsRow';
import { ProfileSection } from '@/components/provider/ProfileSection';
import { TradeRequestsSection } from '@/components/provider/TradeRequestsSection';
import { tradeRequestStrings } from '@/components/provider/trade-requests';
import { useTradeRequests } from '@/components/provider/useTradeRequests';
import { useProviderProfile } from '@/components/provider/useProviderProfile';
import { LanguagePicker } from '@/components/profile/LanguagePicker';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Profil tab of a provider (the file is account.tsx, the tab title is "Profil"): the profile of the
// provider from GET /api/provider/profile, then the logout. The name and the delegation are in the
// profile card, so the plain name and e-mail card of AccountSection is hidden. Pulling the screen down
// reloads the profile quietly.
export default function AccountScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const profile = useProviderProfile({ refreshOnFocus: true });
  const requests = useTradeRequests(tradeRequestStrings.failed);

  const refresh = async () => {
    await Promise.all([profile.refresh(), requests.refresh()]);
  };
  return (
    <Screen
      tabBar
      refreshControl={
        <RefreshControl
          refreshing={profile.refreshing || requests.refreshing}
          onRefresh={refresh}
          tintColor={colors.text}
          colors={[colors.primary]}
          progressBackgroundColor={colors.surface}
          progressViewOffset={insets.top}
        />
      }
    >
      <AccountSection identity={false}>
        <ProfileSection profile={profile} />
        <TradeRequestsSection requests={requests} />
        <NotificationSettingsRow />
      </AccountSection>
      <LanguagePicker />
      <DeleteAccountRow />
    </Screen>
  );
}
