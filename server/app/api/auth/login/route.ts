import { randomUUID } from 'node:crypto';

import { isSuspended } from '@/lib/admin/warning-rules';
import { validationError } from '@/lib/api-error';
import { hashPassword, signToken, verifyPassword } from '@/lib/auth';
import { currentUserSelect } from '@/lib/auth/current-user';
import { readJsonObject } from '@/lib/auth/request';
import { accountSuspended, authJson, invalidCredentials } from '@/lib/auth/responses';
import { prisma } from '@/lib/prisma';
import { loginSchema } from '@/lib/validation/auth';

// A real bcrypt hash (same cost as the stored ones) of a random text that nobody knows. It is made
// when the module loads, so the first unknown email is not slower than the next ones.
//
// Why: when the email has no account there is no hash to check. Answering at once would be about
// 70 ms faster than a wrong password, and that difference would tell an attacker which emails have an
// account. So the password is always compared, with this hash when there is no user.
const dummyHash = hashPassword(randomUUID());

// Public route: log in with an email and a password. Answers 200 { token, user }, 401
// INVALID_CREDENTIALS with the same message for an unknown email and for a wrong password, or 403
// ACCOUNT_SUSPENDED for a suspended provider (see docs/api-contract.md, "Log in").
export async function POST(request: Request) {
  const read = await readJsonObject(request);
  if (!read.ok) {
    return read.response;
  }

  const parsed = loginSchema.safeParse(read.body);
  if (!parsed.success) {
    return validationError(parsed.error);
  }
  const { email, password } = parsed.data;

  const found = await prisma.user.findUnique({
    where: { email },
    select: {
      ...currentUserSelect,
      passwordHash: true,
      deletedAt: true,
      suspendedUntil: true,
      suspendedIndefinitely: true,
      providerProfile: { select: { status: true } },
    },
  });

  const passwordMatches = await verifyPassword(password, found?.passwordHash ?? (await dummyHash));
  // A deleted account has a random hash and an unusable email, so it never gets here: the check is
  // only a second lock.
  if (!found || found.deletedAt instanceof Date || !passwordMatches) {
    return invalidCredentials();
  }

  // A suspended provider can not log in (403). Only someone who knows the password learns it: a wrong
  // password is still the same 401 as for an unknown email. A PENDING provider can log in, to complete
  // their profile while waiting for the admin.
  // The same for anybody an admin suspended with the warning steps (7 days, or until it is lifted).
  if (found.providerProfile?.status === 'SUSPENDED' || isSuspended(found)) {
    return accountSuspended();
  }

  // The user is built field by field: passwordHash can not be copied into the answer by accident.
  const user = {
    id: found.id,
    name: found.name,
    email: found.email,
    phone: found.phone,
    role: found.role,
    createdAt: found.createdAt,
  };
  const token = await signToken({ userId: user.id, role: user.role });

  return authJson({ token, user }, 200);
}
