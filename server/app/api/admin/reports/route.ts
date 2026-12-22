import { validationError } from '@/lib/api-error';
import { listReports } from '@/lib/admin/reports';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { withNoStore } from '@/lib/reports/responses';
import { adminReportsQuerySchema } from '@/lib/validation/report';

// Admin route: the reports, newest first, with a filter on the status. Answers 200
// { items, page, limit, total }. See docs/api-contract.md, "Admin" and "Reports".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const parsed = adminReportsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  return authJson(await listReports(parsed.data), 200);
}
