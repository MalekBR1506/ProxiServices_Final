import { validationError } from '@/lib/api-error';
import { openCaseFile } from '@/lib/admin/evidence';
import { warningFailed } from '@/lib/admin/warning-responses';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { bookingIdSchema } from '@/lib/validation/booking';
import { evidenceQuerySchema } from '@/lib/validation/dispute';

function notFound(): Response {
  return withNoStore(
    authJson({ error: { code: 'NOT_FOUND', message: 'Booking or report not found.' } }, 404),
  );
}

// Admin route: the case file of a report (docs/api-contract.md, "Booking evidence"): the timeline, the
// chat, the review, the history of both people and the version of the person the report is about.
// `?reportId=` is required and must be a report of this booking: without a report, there is no case
// file. Each opening is written in the admin log (REPORT_OPENED).
// 200 { evidence }, 400 (no reportId), 401, 403 (not an admin), 404.
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = bookingIdSchema.safeParse((await context.params).id);
  if (!id.success) return notFound();
  const query = evidenceQuerySchema.safeParse({
    reportId: new URL(request.url).searchParams.get('reportId') ?? undefined,
  });
  if (!query.success) return withNoStore(validationError(query.error));

  try {
    const evidence = await openCaseFile(id.data, query.data.reportId, auth.user.id);
    if (evidence === null) return notFound();
    return withNoStore(authJson({ evidence }, 200));
  } catch (error) {
    console.error('admin: the case file failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return withNoStore(warningFailed());
  }
}
