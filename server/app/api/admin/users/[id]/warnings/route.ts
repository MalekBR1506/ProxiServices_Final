import { validationError } from '@/lib/api-error';
import { giveWarning, listUserWarnings } from '@/lib/admin/warnings';
import {
  notAParty,
  reportNotFoundForWarning,
  userNotFound,
  warningFailed,
} from '@/lib/admin/warning-responses';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { createWarningSchema, userIdSchema } from '@/lib/validation/warnings';

// Admin routes: the warnings of a user (docs/api-contract.md, "Warnings").
//
// POST: give a warning after a report. Body { reportId, reason, severity?: NORMAL | SERIOUS, note? }.
//   201 { warning, effects } with the steps that were applied (ranking penalty, suspension, confirmation
//   of each booking). 400, 401, 403 (not an admin), 404 (user or report), 409 USER_NOT_IN_REPORT.
//   The warning, its steps and the rows of the admin log are one transaction.
// GET: the warnings of the user and where the user stands now. 200 { warnings, summary }, 404.
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = userIdSchema.safeParse((await context.params).id);
  if (!id.success) return withNoStore(userNotFound());

  const read = await readJsonObject(request);
  if (!read.ok) return withNoStore(read.response);
  const parsed = createWarningSchema.safeParse(read.body);
  if (!parsed.success) return withNoStore(validationError(parsed.error));

  let result;
  try {
    result = await giveWarning(auth.user.id, id.data, parsed.data);
  } catch (error) {
    console.error('admin: the warning failed', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return withNoStore(warningFailed());
  }
  switch (result.kind) {
    case 'ok':
      return withNoStore(authJson({ warning: result.warning, effects: result.effects }, 201));
    case 'user_not_found':
      return withNoStore(userNotFound());
    case 'report_not_found':
      return withNoStore(reportNotFoundForWarning());
    case 'not_a_party':
      return withNoStore(notAParty());
  }
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const id = userIdSchema.safeParse((await context.params).id);
  if (!id.success) return withNoStore(userNotFound());

  const found = await listUserWarnings(id.data);
  if (found === null) return withNoStore(userNotFound());
  return withNoStore(authJson(found, 200));
}
