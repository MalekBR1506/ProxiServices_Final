import { AccountSection } from '@/components/auth/AccountSection';
import { Screen } from '@/components/ui';

// Résumé tab of an admin: for now only who is logged in and the logout. The statistics are built in
// their own task.
export default function OverviewScreen() {
  return (
    <Screen tabBar>
      <AccountSection title="Résumé" />
    </Screen>
  );
}
