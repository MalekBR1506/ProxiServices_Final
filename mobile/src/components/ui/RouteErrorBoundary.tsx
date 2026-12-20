import type { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { crashMessage, crashTitle } from '@/lib/error-messages';
import { useTheme } from '@/lib/theme';

import { ErrorState } from './States';

// The error boundary of a route group. A layout exports it as `ErrorBoundary`:
//   export { RouteErrorBoundary as ErrorBoundary } from '@/components/ui';
// When a screen of the group throws while it renders, the user sees this instead of a white screen:
// a short message and a retry button, which renders the group again. It needs only the theme and the
// safe areas (no tab bar, no data), so it still works when what failed was the navigation itself.
// The error is written to the console in development only, as a warning: an error would open a
// second red LogBox screen on top of this one.
export function RouteErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const { colors, spacing } = useTheme();
  const insets = useSafeAreaInsets();
  // Renders again when the language changes (the texts are read when they are shown).
  useTranslation();

  useEffect(() => {
    if (__DEV__) console.warn('[RouteErrorBoundary]', error);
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
        title={crashTitle()}
        message={crashMessage()}
        onRetry={() => {
          void retry();
        }}
      />
    </View>
  );
}
