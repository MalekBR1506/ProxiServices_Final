import { Stack } from 'expo-router';

import { useTheme } from '@/lib/theme';

// A screen of this group that throws shows ErrorState with "Réessayer" instead of a white screen.
export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';

export default function VerifyLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}
    />
  );
}
