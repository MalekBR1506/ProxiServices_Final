import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { myJobPhotos } from '@/lib/job-photos/service';

// Provider route: every before / after photo of the jobs of the logged-in provider, public or not,
// newest first (60 at most), for "Mes réalisations" where they choose which ones are public
// (docs/api-contract.md, "Job photos"). Answers 200 { items }, 401, or 403 for a client or an admin.
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;
  return authJson({ items: await myJobPhotos(auth.user.id) }, 200);
}
