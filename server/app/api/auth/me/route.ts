import { requireUser } from '@/lib/auth';
import { toPublicUser } from '@/lib/auth/current-user';
import { authJson } from '@/lib/auth/responses';

// Private route: the user of the Bearer token. Answers 200 { user } (the safe fields of toPublicUser, the role comes
// from the database), or 401 UNAUTHENTICATED when there is no valid token or the user no longer
// exists (see docs/api-contract.md, "Current user").
export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) {
    return auth;
  }
  return authJson({ user: toPublicUser(auth.user) }, 200);
}
