import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// Titles are French for now: they move to i18n when it is added.
const tabs: readonly TabConfig[] = [
  { name: 'requests', title: 'Demandes', icon: 'inbox' },
  { name: 'agenda', title: 'Agenda', icon: 'calendar' },
  { name: 'calendar', title: 'Calendrier', icon: 'clock' },
  { name: 'services', title: 'Services', icon: 'tool' },
  { name: 'alerts', title: 'Alertes', icon: 'bell', badge: 'unread' },
  { name: 'account', title: 'Profil', icon: 'user' },
];

export default function ProviderLayout() {
  return <RoleTabs tabs={tabs} />;
}
