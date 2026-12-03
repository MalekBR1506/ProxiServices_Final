import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';

// Titles are French for now: they move to i18n when it is added.
const tabs: readonly TabConfig[] = [
  { name: 'home', title: 'Accueil', icon: 'home' },
  { name: 'search', title: 'Chercher', icon: 'search' },
  { name: 'bookings', title: 'Réservations', icon: 'calendar' },
  { name: 'profile', title: 'Profil', icon: 'user' },
];

export default function ClientLayout() {
  return <RoleTabs tabs={tabs} />;
}
