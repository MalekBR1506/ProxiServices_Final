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
  createdAt: true,
  // Read to say whether the email was verified (see toUserObject): the date itself never leaves.
  emailVerifiedAt: true,
} satisfies Prisma.UserSelect;

export type CurrentUser = Prisma.UserGetPayload<{ select: typeof currentUserSelect }>;

// The user object of the API (docs/api-contract.md, "The user object"), the same in every answer that
// has a user: login, register, reset password, verify email and /me. Built field by field, so nothing
// else of the row (the hash of the password...) can leave by mistake. `emailVerified` is a boolean: the
// date is not shown.
export type UserObject = {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: CurrentUser['role'];
  createdAt: Date;
  emailVerified: boolean;
};

export function toUserObject(user: CurrentUser): UserObject {
  const { id, name, email, phone, role, createdAt, emailVerifiedAt } = user;
  return {
    id,
    name,
    email,
    phone,
    role,
    createdAt,
    // Only a real date counts: anything else (null, or a field that was not read) is "not verified".
    emailVerified: emailVerifiedAt instanceof Date,
  };
}

// The user who sent the request, or null when nobody is logged in: no Bearer token, a token that is
// invalid or expired, a user that no longer exists, or a provider that an admin suspended (their old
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
    select: { ...currentUserSelect, providerProfile: { select: { status: true } } },
  });
  if (found === null) return null;

  const { providerProfile, ...user } = found;
  return providerProfile?.status === 'SUSPENDED' ? null : user;
}
