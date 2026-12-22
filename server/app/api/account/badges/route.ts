import { requireRole } from '@/lib/auth';
import { authJson } from '@/lib/auth/responses';
import { myBadges } from '@/lib/badges/account';

// Private route: the badges of the logged-in client or provider, and how far they are from the missing
// ones (docs/api-contract.md, "My badges"). The user is found from the token, never from an id.
// Answers 200 { role, badges, progress }, 401 UNAUTHENTICATED, 403 FORBIDDEN for an ADMIN (an admin has
// no badges), or 404 NOT_FOUND for a provider account without a profile.
export async function GET(request: Request) {
  const auth = await requireRole(request, 'CLIENT', 'PROVIDER');
  if (auth instanceof Response) return auth;

  const result = await myBadges(auth.user);
  if (result === null) {
    return authJson({ error: { code: 'NOT_FOUND', message: 'No badges for this account.' } }, 404);
  }
  return authJson(result, 200);
}
