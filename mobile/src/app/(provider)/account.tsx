import { AccountSection } from '@/components/auth/AccountSection';
import { LanguagePicker } from '@/components/profile/LanguagePicker';
import { Screen } from '@/components/ui';
import { useTheme } from '@/lib/theme';

// Compte tab of a provider: who is logged in and the logout. The rest of the account is built in
// its own task.
export default function AccountScreen() {
  const { spacing } = useTheme();
  return (
    <Screen tabBar contentStyle={{ gap: spacing.lg }}>
      <AccountSection />
      <LanguagePicker />
    </Screen>
  );
}
