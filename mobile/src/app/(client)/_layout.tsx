import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';
import { getAppLocale, type AppLocale } from '@/lib/locale';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// The tab titles in the three languages of the app. They move to i18n when it is added. The Arabic
// texts should be read by a native speaker before release.
const tabTitles: Record<
  AppLocale,
  Record<'home' | 'search' | 'bookings' | 'notifications' | 'profile', string>
> = {
  fr: {
    home: 'Accueil',
    search: 'Chercher',
    bookings: 'Réservations',
    notifications: 'Alertes',
    profile: 'Profil',
  },
  en: {
    home: 'Home',
    search: 'Search',
    bookings: 'Bookings',
    notifications: 'Alerts',
    profile: 'Profile',
  },
  ar: {
    home: 'الرئيسية',
    search: 'بحث',
    bookings: 'الحجوزات',
    notifications: 'التنبيهات',
    profile: 'الملف الشخصي',
  },
};

function tabsFor(locale: AppLocale): readonly TabConfig[] {
  const titles = tabTitles[locale];
  return [
    { name: 'home', title: titles.home, icon: 'home' },
    { name: 'search', title: titles.search, icon: 'search' },
    { name: 'bookings', title: titles.bookings, icon: 'calendar' },
    { name: 'notifications', title: titles.notifications, icon: 'bell', badge: 'unread' },
    { name: 'profile', title: titles.profile, icon: 'user' },
  ];
}

export default function ClientLayout() {
  return <RoleTabs tabs={tabsFor(getAppLocale())} />;
}
