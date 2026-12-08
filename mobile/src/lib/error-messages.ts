// The French text shown to the user when a call to the API fails, chosen from the `code` of the
// ApiError (lib/api.ts, docs/api-contract.md "Errors"). The server `message` is English and for
// developers: the app never shows it.
//
// ALL the error texts live here, in one place, so the language task (R9) can move them to i18n.

export const ERROR_MESSAGES = {
  // The phone could not reach the server (no network, wrong IP, server down).
  NETWORK_ERROR: 'Impossible de joindre le serveur. Vérifiez votre connexion.',
  // 429: too many requests (the chatbot, docs/chatbot.md).
  RATE_LIMITED: 'Trop de demandes, réessayez dans un instant.',
} as const;

// Any other code (INTERNAL_ERROR, INVALID_RESPONSE, a code that does not exist yet...).
export const DEFAULT_ERROR_MESSAGE = 'Une erreur est survenue.';

// The short title of an error state, with the generic message when the code has no text of its own.
export const ERROR_TITLE = 'Chargement impossible';

export function errorMessage(code: string | undefined): string {
  if (code !== undefined && Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code)) {
    return ERROR_MESSAGES[code as keyof typeof ERROR_MESSAGES];
  }
  return DEFAULT_ERROR_MESSAGE;
}

// A lost connection is shown with its own icon, so the state is not only a red message.
export function isNetworkError(code: string | undefined): boolean {
  return code === 'NETWORK_ERROR';
}

// Shown by the offline banner (components/ui/OfflineBanner.tsx) while the phone has no internet.
export const OFFLINE_MESSAGE = 'Pas de connexion internet';

// Shown by the error boundary of a route group (components/ui/RouteErrorBoundary.tsx) when a screen crashes.
export const CRASH_TITLE = 'Un problème est survenu';
export const CRASH_MESSAGE = "Réessayez, ou revenez à l'accueil.";
