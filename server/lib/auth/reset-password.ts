import { prisma } from '../prisma';
import { createRateLimiter } from '../rate-limit';
import { currentUserSelect, type CurrentUser } from './current-user';
import { CODE_TTL_MS, generateCode, hashCode, MAX_CODE_ATTEMPTS, verifyCode } from './code';
import { hashPassword } from './password';

// Forgot password and reset password (docs/api-contract.md): a 6-digit code is sent by email, then
// exchanged for a new password.

const PURPOSE = 'PASSWORD_RESET';

// 5 uses of each route per 15 minutes, per email and per IP address. The email key counts even for an
// email that has no account, so a 429 tells nothing about who has one. In memory, per server instance
// (see lib/rate-limit.ts); the attempts of a code are counted in the database.
const WINDOW = { limit: 5, windowMs: 15 * 60 * 1000 };
export const resetLimiters = {
  forgotByIp: createRateLimiter(WINDOW),
  forgotByEmail: createRateLimiter(WINDOW),
  resetByIp: createRateLimiter(WINDOW),
  resetByEmail: createRateLimiter(WINDOW),
};

// Only a provider that an admin suspended is refused (like at login). A PENDING one can reset.
const userSelect = {
  ...currentUserSelect,
  emailVerifiedAt: true,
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

  const code = generateCode();
  await prisma.$transaction([
    prisma.verificationCode.deleteMany({ where: { userId: user.id, purpose: PURPOSE } }),
    prisma.verificationCode.create({
      data: {
        userId: user.id,
        purpose: PURPOSE,
        codeHash: hashCode(user.id, PURPOSE, code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    }),
  ]);
  return { email: user.email, code };
}

export type ResetResult = { kind: 'reset'; user: CurrentUser } | { kind: 'invalid-code' };

// Exchanges the code for a new password. Every way to fail gives the same result (`invalid-code`):
// no account, a suspended provider, no code, an expired or used code, a dead code (5 tries), a wrong
// code.
//
// The order matters:
//  1. An attempt is RESERVED first, with one atomic update that only works while the code is unused and
//     has fewer than 5 attempts. Then the code is compared. If the comparison came first, 50 requests
//     sent at the same moment would all be compared before the counter reached 5.
//  2. The code is consumed with another atomic update (`usedAt` must still be empty), in the same
//     transaction that writes the password. Two requests with the right code at the same moment: only
//     one of them changes the password.
export async function resetPassword(input: {
  email: string;
  code: string;
  newPassword: string;
}): Promise<ResetResult> {
  const invalid = { kind: 'invalid-code' } as const;

  const found = await prisma.user.findUnique({ where: { email: input.email }, select: userSelect });
  if (!found || found.providerProfile?.status === 'SUSPENDED') return invalid;

  const now = new Date();
  const candidate = await prisma.verificationCode.findFirst({
    where: {
      userId: found.id,
      purpose: PURPOSE,
      usedAt: null,
      expiresAt: { gt: now },
      attempts: { lt: MAX_CODE_ATTEMPTS },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, codeHash: true },
  });
  if (!candidate) return invalid;

  const reserved = await prisma.verificationCode.updateMany({
    where: { id: candidate.id, usedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (reserved.count === 0) return invalid;

  if (!verifyCode(found.id, PURPOSE, input.code, candidate.codeHash)) return invalid;

  // Slow (bcrypt): done before the transaction, so no lock is held while it runs.
  const passwordHash = await hashPassword(input.newPassword);

  const changed = await prisma.$transaction(async (tx) => {
    const used = await tx.verificationCode.updateMany({
      where: { id: candidate.id, usedAt: null, expiresAt: { gt: now } },
      data: { usedAt: now },
    });
    if (used.count === 0) return false;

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
    await tx.verificationCode.deleteMany({
      where: { userId: found.id, purpose: PURPOSE, id: { not: candidate.id } },
    });
    return true;
  });
  if (!changed) return invalid;

  // Built field by field: nothing but the safe fields of the user can leave.
  const { id, name, email, phone, role, createdAt } = found;
  return { kind: 'reset', user: { id, name, email, phone, role, createdAt } };
}
