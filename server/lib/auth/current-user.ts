import type { Prisma } from '../../app/generated/prisma/client';
import { isSuspended } from '../admin/warning-rules';
import { prisma } from '../prisma';
import { getBearerToken } from './bearer';
import { verifyToken } from './session';

// The fields of a user that may leave the server. passwordHash is never selected, so it can not end
// up in a response or a log by mistake. Add a field here only if it is safe to show. The auth routes
// use it too, so the user object is the same everywhere (docs/api-contract.md, "The user object").
export const currentUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type CurrentUser = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>;

// The user who sent the request, or null when nobody is logged in: no Bearer token, a token that is
// invalid or expired, a user that no longer exists or deleted their account (R17), or a provider that
// an admin suspended (their old
// tokens stop working at once). The user comes from the database, so the role is the current one and
// not the one written in the token when it was signed.
export async function getCurrentUser(request: Request): Promise<CurrentUser | null> {
  const token = getBearerToken(request);
  if (token === null) return null;

  const session = await verifyToken(token);
  if (session === null) return null;

  // The status of the provider profile comes in the same query; it is only read, never returned.
  const found = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      ...currentUserSelect,
      deletedAt: true,
      suspendedUntil: true,
      suspendedIndefinitely: true,
      providerProfile: { select: { status: true } },
    },
  });
  if (found === null) return null;

  const { providerProfile, deletedAt, suspendedUntil, suspendedIndefinitely, ...user } = found;
  // A user an admin suspended (a provider by status, anybody by the warning steps) has no session.
  if (deletedAt instanceof Date || providerProfile?.status === 'SUSPENDED') return null;
  return isSuspended({ suspendedUntil, suspendedIndefinitely }) ? null : user;
}
