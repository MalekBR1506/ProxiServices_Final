import { validationError } from '@/lib/api-error';
import { withNoStore } from '@/lib/admin/responses';
import { listTradeRequests } from '@/lib/admin/trade-requests';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { adminTradeRequestsQuerySchema } from '@/lib/validation/admin';

// Admin route: the trade requests of the providers, the PENDING ones first, with a filter on the
// status. Answers 200 { items, page, limit, total }. See docs/api-contract.md, "Admin trade requests".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const parsed = adminTradeRequestsQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  return authJson(await listTradeRequests(parsed.data), 200);
}
