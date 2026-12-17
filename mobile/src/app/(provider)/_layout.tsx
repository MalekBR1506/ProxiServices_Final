import { useTranslation } from 'react-i18next';

import { RoleTabs } from '@/components/navigation/RoleTabs';
import { tabsFor } from '@/components/navigation/tabs';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

export default function ProviderLayout() {
  const { t } = useTranslation();
  return <RoleTabs tabs={tabsFor('PROVIDER', t)} />;
}
