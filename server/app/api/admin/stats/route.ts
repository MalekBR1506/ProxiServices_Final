import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { getAdminStats } from '@/lib/admin/stats';

// Admin route: the numbers of the overview screen (users, providers by status, bookings, reviews,
// bookings of the last 8 weeks). Answers 200 { stats }. See docs/api-contract.md, "Admin".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;

  return authJson({ stats: await getAdminStats() }, 200);
}
