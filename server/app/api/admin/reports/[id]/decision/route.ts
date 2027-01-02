import { validationError } from '@/lib/api-error';
import { decideReport } from '@/lib/admin/decision';
import { notAParty, userNotFound, warningFailed } from '@/lib/admin/warning-responses';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { invalidReportTransition, reportNotFound } from '@/lib/reports/responses';
import { caseReportIdSchema, decisionSchema } from '@/lib/validation/dispute';

// Admin route: decide a report. Body { outcome: NO_ACTION | WARNING | CREDIT | SUSPENSION, reason,
// userId? }. The reason is required: both people receive the outcome and the reason. Closes the report
// (NO_ACTION: REJECTED, the others: RESOLVED), warns or suspends if asked, writes the admin log and
// notifies both people, in one transaction. Answers 200 { report, effects }, 404, 409 INVALID_TRANSITION
// (already closed), 409 USER_NOT_IN_REPORT, 400 or 500. See docs/api-contract.md, "Report decision".
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = caseReportIdSchema.safeParse((await context.params).id);
  if (!id.success) return withNoStore(reportNotFound());

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);
  const parsed = decisionSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  let result;
  try {
    result = await decideReport(id.data, parsed.data, auth.user.id);
  } catch (error) {
    console.error('admin: the report decision failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return withNoStore(warningFailed());
  }
  switch (result.kind) {
    case 'ok':
      return withNoStore(authJson({ report: result.report, effects: result.effects }, 200));
    case 'not_found':
      return withNoStore(reportNotFound());
    case 'conflict':
      return withNoStore(
        invalidReportTransition(
          result.status,
          parsed.data.outcome === 'NO_ACTION' ? 'REJECTED' : 'RESOLVED',
        ),
      );
    case 'user_not_found':
      return withNoStore(userNotFound());
    case 'not_a_party':
      return withNoStore(notAParty());
  }
}
