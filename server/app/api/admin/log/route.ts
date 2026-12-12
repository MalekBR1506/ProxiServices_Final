import { validationError } from '@/lib/api-error';
import { listAdminLog } from '@/lib/admin/log';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { adminLogQuerySchema } from '@/lib/validation/admin';

// Admin route: the log of what the admins did, newest first, with filters on the target. Answers 200
// { items, page, limit, total } or 400. Read only: there is no POST, PATCH or DELETE, so the log can not
// be edited or deleted through the API (the rows are written by the admin routes themselves, in the
// same transaction as the action). See docs/api-contract.md, "Admin log".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const parsed = adminLogQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  return authJson(await listAdminLog(parsed.data), 200);
}
