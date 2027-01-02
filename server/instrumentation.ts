import * as Sentry from '@sentry/nextjs';

export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    await import('./sentry.server.config');
  }
}

// Next.js calls this for every error raised in a route handler or a server component.
// It does nothing when Sentry was not initialised (no SENTRY_DSN).
export const onRequestError = Sentry.captureRequestError;
