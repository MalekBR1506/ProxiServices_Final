import type { Prisma } from '../../app/generated/prisma/client';
// Relative path on purpose: the tests replace this module with vi.mock, and Vitest does not know the
// "@/" alias.
import { prisma } from '../prisma';
import { getBearerToken } from './bearer';
import { verifyToken } from './session';

// The fields of a user that may leave the server. passwordHash is never selected, so it can not end
// up in a response or a log by mistake. Add a field here only if it is safe to show.
const currentUserSelect = {
  id: true,
  name: true,
  email: true,
  phone: true,
  role: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export type CurrentUser = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>;

// The user who sent the request, or null when nobody is logged in: no Bearer token, a token that is
// invalid or expired, or a user that no longer exists. The user comes from the database, so the role
// is the current one and not the one written in the token when it was signed.
export async function getCurrentUser(request: Request): Promise<CurrentUser | null> {
  const token = getBearerToken(request);
  if (token === null) return null;

  const session = await verifyToken(token);
  if (session === null) return null;

  return prisma.user.findUnique({ where: { id: session.userId }, select: currentUserSelect });
}
