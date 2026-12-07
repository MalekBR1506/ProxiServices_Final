import { Stack } from 'expo-router';

import { useTheme } from '@/lib/theme';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// The screens that are not tabs: provider/[id], booking/new, chat, review/[bookingId], ui-kit...
// Put every new one in this folder. The root layout only lets a logged-in user (any role) open it,
// so a screen added here is protected without doing anything (see lib/auth-routes.ts).
export default function AppLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
