import type { Prisma, VerificationPurpose } from '../../app/generated/prisma/client';
import { prisma } from '../prisma';
import { CODE_TTL_MS, generateCode, hashCode, MAX_CODE_ATTEMPTS, verifyCode } from './code';

// What the routes that send a 6-digit code and the routes that check it have in common: reset password
// and email verification use the same three steps (docs/api-contract.md).

// Creates a code for the user and returns it (only its hash is stored). The old codes of the same
// purpose are deleted in the same transaction, so there is never more than one code that can be used.
export async function issueCode(userId: string, purpose: VerificationPurpose): Promise<string> {
  const code = generateCode();
  await prisma.$transaction([
    prisma.verificationCode.deleteMany({ where: { userId, purpose } }),
    prisma.verificationCode.create({
      data: {
        userId,
        purpose,
        codeHash: hashCode(userId, purpose, code),
        expiresAt: new Date(Date.now() + CODE_TTL_MS),
      },
    }),
  ]);
  return code;
}

// Checks the code a user typed. Returns the id of their code when it is right, or null for every way
// to fail (no code, expired, used, dead after 5 tries, wrong): the caller gives one answer for all.
//
// An attempt is RESERVED first, with one atomic update that only works while the code is unused and has
// fewer than 5 attempts. Then the code is compared. If the comparison came first, 50 requests sent at
// the same moment would all be compared before the counter reached 5.
//
// The code is NOT used up here: the caller consumes it (consumeCode) in the transaction that does
// what the code is for, so a code is never used up for nothing.
export async function checkCode(
  userId: string,
  purpose: VerificationPurpose,
  code: string,
  now: Date,
): Promise<string | null> {
  const candidate = await prisma.verificationCode.findFirst({
    where: {
      userId,
      purpose,
      usedAt: null,
      expiresAt: { gt: now },
      attempts: { lt: MAX_CODE_ATTEMPTS },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, codeHash: true },
  });
  if (!candidate) return null;

  const reserved = await prisma.verificationCode.updateMany({
    where: { id: candidate.id, usedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
    data: { attempts: { increment: 1 } },
  });
  if (reserved.count === 0) return null;

  return verifyCode(userId, purpose, code, candidate.codeHash) ? candidate.id : null;
}

// Gives back the attempt that checkCode reserved, for a check that does not use the code: a right code
// must not count against its 5 tries, or it could be refused when it is used just after.
export async function releaseAttempt(codeId: string): Promise<void> {
  await prisma.verificationCode.updateMany({
    where: { id: codeId, usedAt: null, attempts: { gt: 0 } },
    data: { attempts: { decrement: 1 } },
  });
}

// Uses the code up, inside the transaction `tx`. One atomic update ("used" must still be empty): when
// two requests with the right code arrive at the same moment, only one of them gets true.
export async function consumeCode(
  tx: Prisma.TransactionClient,
  codeId: string,
  now: Date,
): Promise<boolean> {
  const used = await tx.verificationCode.updateMany({
    where: { id: codeId, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  return used.count === 1;
}

// Any other code of this user for this purpose is useless once one was used.
export async function deleteOtherCodes(
  tx: Prisma.TransactionClient,
  userId: string,
  purpose: VerificationPurpose,
  keepId: string,
): Promise<void> {
  await tx.verificationCode.deleteMany({ where: { userId, purpose, id: { not: keepId } } });
}
