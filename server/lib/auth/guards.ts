import type { Role } from '../../app/generated/prisma/client';
import { type CurrentUser, getCurrentUser } from './current-user';
import { forbidden, unauthenticated } from './responses';

// Guards for the routes that need a login. Each one returns either `{ user }` or a ready Response
// (401 or 403) that the route sends back as it is. The user is read from the database by
// getCurrentUser, so the role is the current one, not the one written in the token.
//
//   export async function POST(request: Request) {
//     const auth = await requireRole(request, 'PROVIDER');
//     if (auth instanceof Response) return auth;
//     const { user } = auth;
//     // ... user.id, user.role
//   }
//
// Use requireUser when any logged-in user may call the route, requireRole when only some roles may
// (several roles: requireRole(request, 'CLIENT', 'PROVIDER')).
export type Authenticated = { user: CurrentUser };

// 401 UNAUTHENTICATED when nobody is logged in: no token, an invalid or expired token, or a user
// that no longer exists.
export async function requireUser(request: Request): Promise<Authenticated | Response> {
  const user = await getCurrentUser(request);
  return user ? { user } : unauthenticated();
}

// Like requireUser, then 403 FORBIDDEN when the role of the user is not one of `roles`.
export async function requireRole(
  request: Request,
  ...roles: [Role, ...Role[]]
): Promise<Authenticated | Response> {
  const auth = await requireUser(request);
  if (auth instanceof Response) {
    return auth;
  }
  return roles.includes(auth.user.role) ? auth : forbidden();
}
