import { HistoryLink } from '@/components/admin/HistoryLink';
import { AccountSection } from '@/components/auth/AccountSection';
import { AppearanceSection } from '@/components/settings/AppearanceSection';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Résumé tab of an admin: for now only who is logged in, the appearance setting and the logout. The statistics are built in
// their own task.
export default function OverviewScreen() {
  const { spacing } = useTheme();

  return (
    <Screen tabBar>
      <AccountSection title="Résumé" />
      <AppearanceSection style={{ marginTop: spacing.lg }} />
      <HistoryLink />
    </Screen>
  );
}
