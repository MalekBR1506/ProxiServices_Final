import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';

// Titles are French for now: they move to i18n when it is added.
const tabs: readonly TabConfig[] = [
  { name: 'requests', title: 'Demandes', icon: 'inbox' },
  { name: 'agenda', title: 'Agenda', icon: 'calendar' },
  { name: 'services', title: 'Services', icon: 'tool' },
  { name: 'account', title: 'Profil', icon: 'user' },
];

export default function ProviderLayout() {
  return <RoleTabs tabs={tabs} />;
}
