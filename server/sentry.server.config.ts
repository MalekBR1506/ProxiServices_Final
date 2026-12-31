import * as Sentry from '@sentry/nextjs';

import { scrubEvent } from './lib/monitoring/scrub-event';

// Error reporting is on only when SENTRY_DSN is set. With an empty or missing DSN nothing is
// initialised, so the server runs as before.
const dsn = process.env.SENTRY_DSN?.trim();

if (dsn) {
  Sentry.init({
    dsn,
    // Sentry 11 removed `sendDefaultPii` and collects everything unless told otherwise, so every
    // category that can hold personal data is turned off here (the same as `sendDefaultPii: false`).
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: {
        request: { deny: ['authorization', 'forwarded', '-ip', 'remote-', 'via', '-user'] },
        response: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
      },
      httpBodies: [],
      urlQueryParams: { deny: ['forwarded', '-ip', 'remote-', 'via', '-user'] },
      genAI: { inputs: false, outputs: false },
      databaseQueryData: false,
      graphQL: { document: false, variables: false },
    },
    // Last step before an event leaves: remove emails, phone numbers, tokens, headers and cookies.
    // If scrubbing fails the event is dropped, never sent as it was.
    beforeSend: (event) => scrubEvent(event),
    // Errors only: no performance tracing.
    tracesSampleRate: 0,
  });
}
