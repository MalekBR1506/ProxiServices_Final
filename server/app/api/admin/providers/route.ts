import { validationError } from '@/lib/api-error';
import { listProviders } from '@/lib/admin/providers';
import { withNoStore } from '@/lib/admin/responses';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { adminProvidersQuerySchema } from '@/lib/validation/admin';

// Admin route: the providers, newest account first, with their status and a filter on it. Answers
// 200 { items, page, limit, total }. See docs/api-contract.md, "Admin".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const parsed = adminProvidersQuerySchema.safeParse(
    Object.fromEntries(new URL(request.url).searchParams),
  );
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  return authJson(await listProviders(parsed.data), 200);
}
