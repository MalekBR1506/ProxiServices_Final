import { RoleTabs, type TabConfig } from '@/components/navigation/RoleTabs';
import { providerTabTitles } from '@/components/provider/calendar-tab';
import { useAppLocale } from '@/lib/locale';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// Five tabs. The agenda of the bookings and the weekly hours are the two sections of "Calendrier".
export default function ProviderLayout() {
  const locale = useAppLocale();
  const titles = providerTabTitles(locale);
  const tabs: readonly TabConfig[] = [
    { name: 'requests', title: titles.requests, icon: 'inbox' },
    { name: 'calendar', title: titles.calendar, icon: 'calendar' },
    { name: 'services', title: titles.services, icon: 'tool' },
    { name: 'alerts', title: titles.alerts, icon: 'bell', badge: 'unread' },
    { name: 'account', title: titles.account, icon: 'user' },
  ];
  return <RoleTabs tabs={tabs} />;
}
