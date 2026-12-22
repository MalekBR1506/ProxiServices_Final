import { Stack } from 'expo-router';

import { useTheme } from '@/lib/theme';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

// The screens that open on top of the admin tabs, with a back arrow: the history of the admin actions.
// The root layout only lets an ADMIN open this group (lib/auth-routes.ts). A new admin-only screen that
// is not a tab goes in this folder.
export default function AdminScreensLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
