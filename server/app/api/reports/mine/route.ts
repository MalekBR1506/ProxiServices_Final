import { validationError } from '@/lib/api-error';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { listMyReports } from '@/lib/reports/list';
import { withNoStore } from '@/lib/reports/responses';
import { myReportsQuerySchema } from '@/lib/validation/report';

// The reports the logged-in client or provider wrote, newest first. Answers 200
// { items, page, limit, total }. See docs/api-contract.md, "List my reports".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const query = myReportsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!query.success) return withNoStore(validationError(query.error));

  return authJson(await listMyReports(auth.user.id, query.data), 200);
}
