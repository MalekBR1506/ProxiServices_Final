import { validationError } from '@/lib/api-error';
import { withNoStore } from '@/lib/admin/responses';
import { getAdminStats } from '@/lib/admin/stats';
import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { statsQuerySchema } from '@/lib/validation/admin';

// Admin route: the numbers of the overview screen (users, providers by status, bookings, reviews,
// bookings of the last 8 weeks) and, in `period`, the numbers of the chosen period:
// GET /api/admin/stats?period=7d|30d|12m (7d without it; any other value is a 400 VALIDATION_ERROR).
// Answers 200 { stats }. See docs/api-contract.md, "Admin", "Stats".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  const params = new URL(request.url).searchParams;
  const parsed = statsQuerySchema.safeParse({ period: params.get('period') ?? undefined });
  if (!parsed.success) {
    return withNoStore(validationError(parsed.error));
  }

  return authJson({ stats: await getAdminStats(new Date(), parsed.data.period) }, 200);
}
