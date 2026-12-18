import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { createReport } from '@/lib/reports/create';
import {
  bookingNotFound,
  bookingNotReportable,
  reportAlreadyExists,
  withNoStore,
} from '@/lib/reports/responses';
import { createReportSchema } from '@/lib/validation/report';

// Client or provider route: report a problem about one of your bookings. Body { bookingId, reason, description }.
// The author is the logged-in user, never a value of the body, and the status starts as OPEN.
// Answers 201 { report }, 404 NOT_FOUND (the booking does not exist or is not the caller's, the same
// answer for both), 409 BOOKING_NOT_REPORTABLE (never accepted), 409 REPORT_ALREADY_EXISTS (one open
// report per booking) or 400.
// See docs/api-contract.md, "Reports".
export async function POST(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);

  const parsed = createReportSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  const result = await createReport(auth.user, parsed.data);
  switch (result.kind) {
    case 'created':
      return authJson({ report: result.report }, 201);
    case 'booking-not-found':
      return bookingNotFound();
    case 'not-reportable':
      return bookingNotReportable();
    case 'already-reported':
      return reportAlreadyExists();
  }
}
