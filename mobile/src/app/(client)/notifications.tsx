import { NotificationsScreen } from '@/components/notifications/NotificationsScreen';

// The notifications tab of the client. The same screen as the provider's (app/(provider)/alerts.tsx):
// a route file name must be unique across the groups.
export default function ClientNotificationsRoute() {
  return <NotificationsScreen />;
}
