import { prisma } from '../prisma';
import { createRateLimiter } from '../rate-limit';
import {
  checkCode,
  consumeCode,
  deleteOtherCodes,
  issueCode,
  releaseAttempt,
} from './code-store';
import { currentUserSelect, toUserObject, type UserObject } from './current-user';
import { hashPassword, verifyPassword } from './password';

// Forgot password and reset password (docs/api-contract.md): a 6-digit code is sent by email, then
// exchanged for a new password.

const PURPOSE = 'PASSWORD_RESET';

// 5 uses of each route per 15 minutes per IP address, and per email for "forgot password" (it stops
// email flooding). Reset is NOT limited per email: anybody could then block the reset of somebody else
// by sending their email 5 times. Guessing is stopped by the 5 attempts of a code, counted in the
// database. The email key of "forgot password" counts even for an email that has no account, so a 429
// tells nothing about who has one. In memory, per server instance (see lib/rate-limit.ts).
const WINDOW = { limit: 5, windowMs: 15 * 60 * 1000 };
export const resetLimiters = {
  forgotByIp: createRateLimiter(WINDOW),
  forgotByEmail: createRateLimiter(WINDOW),
  resetByIp: createRateLimiter(WINDOW),
  checkByIp: createRateLimiter(WINDOW),
};

// Only a provider that an admin suspended is refused (like at login). A PENDING one can reset.
const userSelect = {
  ...currentUserSelect,
  providerProfile: { select: { status: true } },
} as const;

// Creates a code for this email. Returns null when nobody gets one (no account, or a suspended
// provider): the route answers the same thing in every case. The code is returned so the route can
// send it; only a hash of it is stored.
//
// The old codes of the user are deleted in the same transaction as the new one is created, so there is
// never more than one code that can be used.
export async function issueResetCode(
  email: string,
): Promise<{ email: string; code: string } | null> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, providerProfile: { select: { status: true } } },
  });
  if (!user || user.providerProfile?.status === 'SUSPENDED') return null;

  const code = await issueCode(user.id, PURPOSE);
  return { email: user.email, code };
}

// Is this the right reset code? Asked before the user types the new password. The code is not used up,
// a wrong one counts as one of its 5 tries, and every way to fail gives the same `false`.
export async function checkResetCode(input: { email: string; code: string }): Promise<boolean> {
  const found = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true, providerProfile: { select: { status: true } } },
  });
  if (!found || found.providerProfile?.status === 'SUSPENDED') return false;

  const codeId = await checkCode(found.id, PURPOSE, input.code, new Date());
  if (codeId === null) return false;

  await releaseAttempt(codeId);
  return true;
}

export type ResetResult =
  { kind: 'reset'; user: UserObject } | { kind: 'invalid-code' } | { kind: 'same-password' };

// Exchanges the code for a new password. Every way to fail gives the same result (`invalid-code`):
// no account, a suspended provider, no code, an expired or used code, a dead code (5 tries), a wrong
// code.
//
// The checking of the code (an attempt is reserved first, then the code is compared) and the use of the
// code (one atomic update) are in lib/auth/code-store.ts, shared with the email verification.
export async function resetPassword(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<ResetResult> {
  const invalid = { kind: 'invalid-code' } as const;

  const found = await prisma.user.findUnique({
    where: { email: input.email },
    select: { ...userSelect, passwordHash: true },
  });
  if (!found || found.providerProfile?.status === 'SUSPENDED') return invalid;

  const now = new Date();
  // The code is checked (an attempt is reserved first, see lib/auth/code-store.ts), but not used up yet.
  const codeId = await checkCode(found.id, PURPOSE, input.code, now);
  if (codeId === null) return invalid;

  // Only told to somebody who has the right code. The code is not used up: they can choose another one.
  if (await verifyPassword(input.newPassword, found.passwordHash)) return { kind: 'same-password' };

  // Slow (bcrypt): done before the transaction, so no lock is held while it runs.
  const passwordHash = await hashPassword(input.newPassword);

  const changed = await prisma.$transaction(async (tx) => {
    // Used up in the same transaction that writes the password: two requests with the right code at the
    // same moment, only one of them changes the password.
    if (!(await consumeCode(tx, codeId, now))) return false;

    await tx.user.update({
      where: { id: found.id },
      data: {
        passwordHash,
        // Tokens issued before this moment stop working (lib/auth/current-user.ts).
        passwordChangedAt: now,
        // The code came to the inbox of this email: that proves it is theirs.
        emailVerifiedAt: found.emailVerifiedAt ?? now,
      },
    });
    // Any other reset code of this user is useless now.
    await deleteOtherCodes(tx, found.id, PURPOSE, codeId);
    return true;
  });
  if (!changed) return invalid;

  // The email is verified now, whatever it was before.
  return {
    kind: 'reset',
    user: toUserObject({ ...found, emailVerifiedAt: found.emailVerifiedAt ?? now }),
  };
}
