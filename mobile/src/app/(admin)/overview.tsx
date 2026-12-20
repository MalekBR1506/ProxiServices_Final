import { useTranslation } from 'react-i18next';

import { HistoryLink } from '@/components/admin/HistoryLink';
import { AccountSection } from '@/components/auth/AccountSection';
import { Screen } from '@/components/ui';

// Résumé tab of an admin: for now only who is logged in and the logout. The statistics are built in
// their own task.
export default function OverviewScreen() {
  const { t } = useTranslation();
  return (
    <Screen tabBar>
      <AccountSection title={t('admin.summary')} />
      <HistoryLink />
    </Screen>
  );
}
