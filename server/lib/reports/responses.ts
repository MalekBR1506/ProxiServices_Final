import type { ReportStatus } from '@/app/generated/prisma/client';
import { authJson } from '@/lib/auth/responses';

// Answers of the report routes, in the contract shape { error: { code, message } }. Every answer of a
// report route is `no-store`: a report holds what a client wrote about a booking.

// The 400 answers come from the shared helpers (lib/api-error.ts, lib/auth/request.ts), which do not
// say how to cache them.
export function withNoStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

// 404: the booking does not exist, or it is not the caller's. The same answer for both, so nobody can
// find out that a booking of somebody else exists.
export function bookingNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Booking not found.' } }, 404);
}

// 404: the report does not exist.
export function reportNotFound(): Response {
  return authJson({ error: { code: 'NOT_FOUND', message: 'Report not found.' } }, 404);
}

// 409: the booking was never accepted, so there is nothing to report yet.
export function bookingNotReportable(): Response {
  return authJson(
    {
      error: {
        code: 'BOOKING_NOT_REPORTABLE',
        message: 'This booking can not be reported: it was never accepted.',
      },
    },
    409,
  );
}

// 409: the caller already has an open report about this booking.
export function reportAlreadyExists(): Response {
  return authJson(
    {
      error: {
        code: 'REPORT_ALREADY_EXISTS',
        message: 'You already have an open report about this booking.',
      },
    },
    409,
  );
}

// 409: the report is in a status that does not allow the change (a RESOLVED report can not be reopened).
export function invalidReportTransition(from: ReportStatus, to: ReportStatus): Response {
  return authJson(
    {
      error: {
        code: 'INVALID_TRANSITION',
        message: `Cannot change a report from ${from} to ${to}.`,
      },
    },
    409,
  );
}

// 500: a change and its row of the admin log could not be saved: nothing was changed.
export function internalError(): Response {
  return authJson({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } }, 500);
}

// 409: the person already gave their version of this report (one answer only).
export function responseAlreadySent(): Response {
  return authJson(
    {
      error: {
        code: 'RESPONSE_ALREADY_SENT',
        message: 'You already gave your version of this report.',
      },
    },
    409,
  );
}

// 409: more than 48 hours since the report was made, or the report is already closed.
export function responseWindowClosed(): Response {
  return authJson(
    {
      error: {
        code: 'RESPONSE_WINDOW_CLOSED',
        message: 'The time to give your version is over.',
      },
    },
    409,
  );
}
