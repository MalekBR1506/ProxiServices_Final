import { AccountSection } from '@/components/auth/AccountSection';
import { ProfileSection } from '@/components/provider/ProfileSection';
import { Screen } from '@/components/ui';

// Profil tab of a provider (the file is account.tsx, the tab title is "Profil"): the profile of the
// provider from GET /api/provider/profile, then the logout. The name and the delegation are in the
// profile card, so the plain name and e-mail card of AccountSection is hidden.
export default function AccountScreen() {
  return (
    <Screen tabBar>
      <AccountSection identity={false}>
        <ProfileSection />
      </AccountSection>
    </Screen>
  );
}
