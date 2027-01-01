import type { Prisma } from '../../app/generated/prisma/client';
import { prisma } from '../prisma';
import { getBearerToken } from './bearer';
import { readToken } from './session';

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
  // Null only for a deleted account (R17), which can not log in, so it never leaves in practice.
  phone: string | null;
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
// invalid or expired, a user that no longer exists or deleted their account (R17), a provider that an
// admin suspended (their old tokens stop working at once), or a token that was issued BEFORE the last
// change of the password (see below). The user comes from the database, so the role is the current one
// and not the one written in the token when it was signed.
export async function getCurrentUser(request: Request): Promise<CurrentUser | null> {
  const token = getBearerToken(request);
  if (token === null) return null;

  const session = await readToken(token);
  if (session === null) return null;

  // The status of the provider profile and the date of the last password change come in the same
  // query; they are only read, never returned.
  const found = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      ...currentUserSelect,
      passwordChangedAt: true,
      deletedAt: true,
      providerProfile: { select: { status: true } },
    },
  });
  if (found === null) return null;

  const { providerProfile, passwordChangedAt, deletedAt, ...user } = found;
  if (deletedAt instanceof Date || providerProfile?.status === 'SUSPENDED') return null;
  if (issuedBeforePasswordChange(session.issuedAt, passwordChangedAt)) return null;
  return user;
}

// A password change (reset or change in the profile) ends every session that began before it: the
// person who took a phone, or who knew the old password, is logged out everywhere. The token that the
// change itself returns is issued after it, so it stays valid.
//
// `iat` has a precision of one second and the date of the change has milliseconds, so they are compared
// in whole seconds. That way the new token, issued in the same second as the change, is accepted. The
// price is that an OLD token issued in that very same second is accepted too: a window of one second,
// during which somebody would have to get a token and the password reset happens. A user who never
// changed their password (no date) is never concerned. When a change happened, a token with no `iat` is
// refused: its age is unknown, so it can not be proven to be newer.
function issuedBeforePasswordChange(issuedAt: number | null, changedAt: Date | null): boolean {
  // Only a real date is a change (the database gives null or a Date).
  if (!(changedAt instanceof Date)) return false;
  if (issuedAt === null) return true;
  return issuedAt < Math.floor(changedAt.getTime() / 1000);
}
