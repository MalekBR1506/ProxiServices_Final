import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';

// Titles are French for now: they move to i18n when it is added.
const tabs: readonly TabConfig[] = [
  { name: 'overview', title: 'Résumé', icon: 'grid' },
  { name: 'providers', title: 'Artisans', icon: 'users' },
  { name: 'reports', title: 'Signalements', icon: 'flag' },
];

export default function AdminLayout() {
  return <RoleTabs tabs={tabs} />;
}
