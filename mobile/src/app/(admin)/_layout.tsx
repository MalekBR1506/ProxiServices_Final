import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// Titles are French for now: they move to i18n when it is added.
const tabs: readonly TabConfig[] = [
  { name: 'overview', title: 'Résumé', icon: 'grid' },
  { name: 'providers', title: 'Artisans', icon: 'users' },
  { name: 'reports', title: 'Signalements', icon: 'flag' },
];

export default function AdminLayout() {
  return <RoleTabs tabs={tabs} />;
}
