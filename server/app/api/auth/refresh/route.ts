import {
  getBearerToken,
  requireUser,
  shouldRenew,
  signToken,
  verifyTokenWithAge,
} from '@/lib/auth';
import { refreshLimiter } from '@/lib/auth/refresh-limit';
import { rateLimited } from '@/lib/auth/reset-responses';
import { authJson, unauthenticated } from '@/lib/auth/responses';

// Private route: the app calls it when it starts. A valid token that is more than 1 day old is replaced by
// a new one of 30 days, so a user who opens the app at least once a month stays logged in; a younger
// token is given back as it is. Answers 200 { token, user, renewed }, or 401 UNAUTHENTICATED for no
// token, an invalid or expired one, or a user that no longer exists (the same guard as every private
// route, so a token that a password change made stale is refused too), or 429 RATE_LIMITED after 20
// calls in an hour for the same account (Retry-After says when to try again). The role of the new token is the
// current one of the database. See docs/api-contract.md, "Renew the token".
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const limit = refreshLimiter.check(auth.user.id);
  if (!limit.allowed) return rateLimited(limit.retryAfterSeconds);

  const token = getBearerToken(request);
  const session = token === null ? null : await verifyTokenWithAge(token);
  if (token === null || session === null) return unauthenticated();

  if (!shouldRenew(session.issuedAt)) {
    return authJson({ token, user: auth.user, renewed: false }, 200);
  }
  const renewed = await signToken({ userId: auth.user.id, role: auth.user.role });
  return authJson({ token: renewed, user: auth.user, renewed: true }, 200);
}
