import * as Sentry from '@sentry/react-native';

import { scrubEvent } from '@/lib/scrub-event';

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
    // Last step before an event leaves: remove emails, phone numbers, tokens, headers and cookies.
    // If scrubbing fails the event is dropped, never sent as it was.
    beforeSend: (event) => scrubEvent(event),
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
