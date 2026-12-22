import type { Prisma } from '../../app/generated/prisma/client';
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
  avatarUrl: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type CurrentUser = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>;

// The user object of the answers (register, login, /me): built field by field from currentUserSelect,
// so every route returns exactly the same fields and a secret (passwordHash) or an internal field
// (deletedAt, providerProfile) can not be copied into an answer by accident.
export function toPublicUser(user: CurrentUser): CurrentUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
  };
}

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
      providerProfile: { select: { status: true } },
    },
  });
  if (found === null) return null;

  const { providerProfile, deletedAt, ...user } = found;
  return deletedAt instanceof Date || providerProfile?.status === 'SUSPENDED' ? null : user;
}
