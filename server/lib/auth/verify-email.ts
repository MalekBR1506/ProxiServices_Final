import { prisma } from '../prisma';
import { createRateLimiter } from '../rate-limit';
import { checkCode, consumeCode, deleteOtherCodes, issueCode } from './code-store';

// Email verification (docs/api-contract.md): a 6-digit code is sent to the email at registration, and
// the logged-in user types it to prove that the email is theirs.

const PURPOSE = 'EMAIL_VERIFY';

// 5 uses of each route per 15 minutes, per logged-in user and per IP address. In memory, per server
// instance (see lib/rate-limit.ts); the attempts of a code are counted in the database.
const WINDOW = { limit: 5, windowMs: 15 * 60 * 1000 };
export const verifyLimiters = {
  verifyByIp: createRateLimiter(WINDOW),
  verifyByUser: createRateLimiter(WINDOW),
  resendByIp: createRateLimiter(WINDOW),
  resendByUser: createRateLimiter(WINDOW),
};

// Creates a new code for the user, to be sent by email (the old one is cancelled).
export function issueVerificationCode(userId: string): Promise<string> {
  return issueCode(userId, PURPOSE);
}

export type VerifyResult = { kind: 'verified'; emailVerifiedAt: Date } | { kind: 'invalid-code' };

// Checks the code of a user whose email is not verified yet, and marks the email as verified. Every way
// to fail gives the same result (no code, expired, used, dead after 5 tries, wrong). The code is used up
// in the same transaction that writes the date, so two requests with the right code at the same moment
// can not both win (see lib/auth/code-store.ts).
export async function verifyEmail(userId: string, code: string): Promise<VerifyResult> {
  const now = new Date();
  const codeId = await checkCode(userId, PURPOSE, code, now);
  if (codeId === null) return { kind: 'invalid-code' };

  const verified = await prisma.$transaction(async (tx) => {
    if (!(await consumeCode(tx, codeId, now))) return false;
    await tx.user.update({ where: { id: userId }, data: { emailVerifiedAt: now } });
    await deleteOtherCodes(tx, userId, PURPOSE, codeId);
    return true;
  });
  return verified ? { kind: 'verified', emailVerifiedAt: now } : { kind: 'invalid-code' };
}
