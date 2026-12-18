import { DeleteAccountRow } from '@/components/account/DeleteAccountRow';
import { AccountSection } from '@/components/auth/AccountSection';
import { Screen } from '@/components/ui';

// Compte tab of a provider: who is logged in and the logout. The rest of the account is built in
// its own task.
export default function AccountScreen() {
  return (
    <Screen tabBar>
      <AccountSection />
      <DeleteAccountRow />
    </Screen>
  );
}
