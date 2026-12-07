import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/lib/theme';

import { ErrorState } from './States';

// The error boundary of a route group. A layout exports it as `ErrorBoundary`:
//   export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';
// When a screen of the group throws while it renders, the user sees this instead of a white screen:
// a short message and "Réessayer", which renders the group again. It needs only the theme and the
// safe areas (no tab bar, no data), so it still works when what failed was the navigation itself.
// The error is written to the console in development only.
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (__DEV__) console.error('[RouteErrorBoundary]', error);
  }, [error]);

  return (
    <View
      style={{
        flex: 1,
        justifyContent: 'center',
        backgroundColor: colors.background,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
        paddingHorizontal: spacing.page,
      }}
    >
      <ErrorState
        onRetry={() => {
          void retry();
        }}
      />
    </View>
  );
}
