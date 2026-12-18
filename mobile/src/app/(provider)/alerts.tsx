import { NotificationsScreen } from '@/components/notifications/NotificationsScreen';

// The notifications tab of the provider. The same screen as the client's
// (app/(client)/notifications.tsx): a route file name must be unique across the groups.
export default function ProviderNotificationsRoute() {
  return <NotificationsScreen />;
}
