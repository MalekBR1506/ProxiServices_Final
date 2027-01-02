import i18n from '@/i18n';

// The text shown to the user when a call to the API fails, chosen from the `code` of the ApiError
// (lib/api.ts, docs/api-contract.md "Errors"). The server `message` is English and for developers:
// the app never shows it.
//
// ALL the error texts live in the dictionaries (src/i18n/*.json, group "errors"). The functions read
// the current language each time they are called, so a component that calls useTranslation() shows
// the new language after a change.

// The key of the text of a code that has one of its own.
const CODE_KEYS = {
  // The phone could not reach the server (no network, wrong IP, server down).
  NETWORK_ERROR: 'errors.network',
  // 429: too many requests (the chatbot, docs/chatbot.md).
  RATE_LIMITED: 'errors.rateLimited',
  // 400: a position (search, booking, provider base) is outside Tunisia.
  OUTSIDE_TUNISIA: 'errors.outsideTunisia',
} as const;

// Any other code (INTERNAL_ERROR, INVALID_RESPONSE, a code that does not exist yet...).
export function defaultErrorMessage(): string {
  return i18n.t('errors.generic');
}

// The short title of an error state, with the generic message when the code has no text of its own.
export function errorTitle(): string {
  return i18n.t('errors.loadFailedTitle');
}

export function errorMessage(code: string | undefined): string {
  if (code !== undefined && Object.prototype.hasOwnProperty.call(CODE_KEYS, code)) {
    return i18n.t(CODE_KEYS[code as keyof typeof CODE_KEYS]);
  }
  return defaultErrorMessage();
}

// A lost connection is shown with its own icon, so the state is not only a red message.
export function isNetworkError(code: string | undefined): boolean {
  return code === 'NETWORK_ERROR';
}

// Shown by the offline banner (components/ui/OfflineBanner.tsx) while the phone has no internet.
export function offlineMessage(): string {
  return i18n.t('errors.offline');
}

// Shown by the error boundary of a route group (components/ui/RouteErrorBoundary.tsx) when a screen crashes.
export function crashTitle(): string {
  return i18n.t('errors.crashTitle');
}

export function crashMessage(): string {
  return i18n.t('errors.crashMessage');
}
