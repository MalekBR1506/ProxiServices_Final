import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { profileNotFound } from '@/lib/providers/responses';
import { getMyShare } from '@/lib/share/service';

// Provider route: the share link of the logged-in provider ("Mon lien", R34). The slug is made on the
// first call and never changes. Answers 200 { share: { slug, referralCount } }: referralCount is the
// number of clients who came through the link. Never cached (authJson).
// See docs/api-contract.md, "Share link".
export async function GET(request: Request) {
  const auth = await requireRole(request, 'PROVIDER');
  if (auth instanceof Response) return auth;

  const share = await getMyShare(auth.user.id);
  if (share === null) return profileNotFound();
  return authJson({ share }, 200);
}
