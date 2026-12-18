import * as Sentry from '@sentry/react-native';

// Error reporting is on only when EXPO_PUBLIC_SENTRY_DSN is set. With an empty or blank DSN nothing
// is initialised and the app runs as before. Returns true when Sentry was started.
export function initSentry(): boolean {
  const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();
  if (!dsn) return false;

  Sentry.init({
    dsn,
    // JavaScript errors only: no native module, so it works in Expo Go.
    enableNative: false,
    // No personal data (user, IP address, cookies).
    sendDefaultPii: false,
    // Errors only: no performance tracing.
    tracesSampleRate: 0,
    // No request headers or bodies in the breadcrumbs of the API calls.
    beforeBreadcrumb: (breadcrumb) => {
      if (breadcrumb.category === 'fetch' || breadcrumb.category === 'xhr') {
        const { url, method, status_code } = breadcrumb.data ?? {};
        return { ...breadcrumb, data: { url, method, status_code } };
      }
      return breadcrumb;
    },
  });
  return true;
}
