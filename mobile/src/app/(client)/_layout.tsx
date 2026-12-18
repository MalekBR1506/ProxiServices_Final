import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// Titles are French for now: they move to i18n when it is added.
const tabs: readonly TabConfig[] = [
  { name: 'home', title: 'Accueil', icon: 'home' },
  { name: 'search', title: 'Chercher', icon: 'search' },
  { name: 'bookings', title: 'Réservations', icon: 'calendar' },
  { name: 'notifications', title: 'Alertes', icon: 'bell', badge: 'unread' },
  { name: 'profile', title: 'Profil', icon: 'user' },
];

export default function ClientLayout() {
  return <RoleTabs tabs={tabs} />;
}
