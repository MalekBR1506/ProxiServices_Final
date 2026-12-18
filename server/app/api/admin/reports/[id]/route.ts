import { validationError } from '@/lib/api-error';
import { changeReportStatus } from '@/lib/admin/reports';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import {
  internalError,
  invalidReportTransition,
  reportNotFound,
  withNoStore,
} from '@/lib/reports/responses';
import { reportIdSchema, reportStatusSchema } from '@/lib/validation/report';

// Admin route: handle a report. Body { "status": "IN_REVIEW" | "RESOLVED" | "REJECTED", "adminNote"? }.
// Answers 200 { report }, 404, 409 INVALID_TRANSITION, 400 or 500 (the change and its row of the admin
// log are one transaction: if one fails, nothing changed). See docs/api-contract.md, "Admin" and
// "Reports".
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  // An id that is empty or too long can not exist.
  const id = reportIdSchema.safeParse((await context.params).id);
  if (!id.success) {
    return reportNotFound();
  }

  const read = await readJsonObject(request);
  if (!read.ok) {
    return withNoStore(read.response);
  }
  const parsed = reportStatusSchema.safeParse(read.body);
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  let result;
  try {
    result = await changeReportStatus(
      id.data,
      parsed.data.status,
      parsed.data.adminNote,
      auth.user.id,
    );
  } catch (error) {
    // The transaction was rolled back: the status did not change. Nothing of the error goes out.
    console.error('admin: the report change failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return internalError();
  }
  switch (result.kind) {
    case 'ok':
      return authJson({ report: result.report }, 200);
    case 'not_found':
      return reportNotFound();
    case 'conflict':
      return invalidReportTransition(result.status, parsed.data.status);
  }
}
