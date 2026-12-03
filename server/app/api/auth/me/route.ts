import { getCurrentUser } from '@/lib/auth';
import { authJson, unauthenticated } from '@/lib/auth/responses';

// Private route: the user of the Bearer token. Answers 200 { user } (six safe fields, the role comes
// from the database), or 401 UNAUTHENTICATED when there is no valid token or the user no longer
// exists (see docs/api-contract.md, "Current user").
export async function GET(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) {
    return unauthenticated();
  }
  return authJson({ user }, 200);
}
