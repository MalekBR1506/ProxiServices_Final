import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { listNeedGroups } from '@/lib/unmet-needs/list';

// Admin route: what clients looked for and did not find, grouped by normalized word with counts, the OPEN
// groups first. Answers 200 { items }. See docs/api-contract.md, "Admin needs".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'ADMIN');
  if (auth instanceof Response) return auth;
  return authJson({ items: await listNeedGroups() }, 200);
}
