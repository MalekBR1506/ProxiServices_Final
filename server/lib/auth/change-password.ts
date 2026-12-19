import { prisma } from '../prisma';
import { createRateLimiter } from '../rate-limit';
import { hashPassword, verifyPassword } from './password';

// Change of the password by a logged-in user (docs/api-contract.md, "Change password").

// 5 tries per 15 minutes and per account: somebody who holds an unlocked phone can not keep guessing
// the current password. In memory, per server instance (see lib/rate-limit.ts).
export const changePasswordLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60 * 1000 });

export type ChangePasswordResult =
  { kind: 'changed' } | { kind: 'wrong-password' } | { kind: 'same-password' };

export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<ChangePasswordResult> {
  const stored = await prisma.user.findUnique({
    where: { id: userId },
    select: { passwordHash: true },
  });
  if (!stored || !(await verifyPassword(input.currentPassword, stored.passwordHash))) {
    return { kind: 'wrong-password' };
  }

  // The current password was right, so comparing the two texts is enough.
  if (input.newPassword === input.currentPassword) return { kind: 'same-password' };

  // Slow (bcrypt): done before the transaction.
  const passwordHash = await hashPassword(input.newPassword);

  await prisma.$transaction([
    // Tokens issued before this moment stop working (lib/auth/current-user.ts).
    prisma.user.update({
      where: { id: userId },
      data: { passwordHash, passwordChangedAt: new Date() },
    }),
    // A reset code that was asked for before the change must not undo it.
    prisma.verificationCode.deleteMany({ where: { userId, purpose: 'PASSWORD_RESET' } }),
  ]);
  return { kind: 'changed' };
}
