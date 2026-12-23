import { after } from 'next/server';

import { validationError } from '@/lib/api-error';
import { hashPassword, signToken } from '@/lib/auth';
import { issueCode } from '@/lib/auth/code-store';
import { currentUserSelect, toUserObject } from '@/lib/auth/current-user';
import { readJsonObject } from '@/lib/auth/request';
import { authJson, emailTaken } from '@/lib/auth/responses';
import { sendCode } from '@/lib/mail';
import { prisma } from '@/lib/prisma';
import { registerSchema } from '@/lib/validation/auth';

// The database refuses a second user with the same email (unique index). It also covers two sign-ups
// with the same email at the same moment, which the check below cannot see.
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// Creates the code that verifies the email and sends it AFTER the answer (sending takes seconds). The
// account exists already: a problem here (the database, the email) must not undo the registration or
// show as an error. It is logged, and the user can ask for a new code (POST /api/auth/resend-code).
async function sendVerificationCode(
  userId: string,
  email: string,
  language: 'fr' | 'ar' | 'en',
): Promise<void> {
  try {
    const code = await issueCode(userId, 'EMAIL_VERIFY');
    after(async () => {
      try {
        await sendCode(email, code, 'EMAIL_VERIFY', language);
      } catch (error) {
        console.error(
          '[register] the verification code could not be sent:',
          error instanceof Error ? error.message : 'unknown error',
        );
      }
    });
  } catch (error) {
    console.error(
      '[register] the verification code could not be created:',
      error instanceof Error ? error.message : 'unknown error',
    );
  }
}

// Public route: create an account and log in. Answers 201 { token, user }; the user never contains
// the password or its hash, and starts with emailVerified false. A 6-digit code is sent to the email,
// to verify it with POST /api/auth/verify-email (see docs/api-contract.md, "Register").
export async function POST(request: Request) {
  const read = await readJsonObject(request);
  if (!read.ok) {
    return read.response;
  }

  const parsed = registerSchema.safeParse(read.body);
  if (!parsed.success) {
    return validationError(parsed.error);
  }
  const { name, email, phone, password, role, language } = parsed.data;

  // Cheap check first: no need to hash a password for an email that is already taken.
  if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
    return emailTaken();
  }

  // Hashed before the transaction so that the database is not kept waiting for bcrypt.
  const passwordHash = await hashPassword(password);

  try {
    // One transaction: the user (and the provider profile of a provider) and the token. If the token
    // can not be signed (for example JWT_SECRET is missing), nothing is created.
    const { user, token } = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          name,
          email,
          phone,
          passwordHash,
          role,
          // The profile is completed later (bio, delegation, services). A new provider is PENDING
          // until an admin approves it: it is not listed by the search before that (and not
          // before it has a service).
          ...(role === 'PROVIDER'
            ? {
                providerProfile: {
                  create: { phone, bio: '', delegation: '', status: 'PENDING' as const },
                },
              }
            : {}),
        },
        select: currentUserSelect,
      });
      return { user: created, token: await signToken({ userId: created.id, role: created.role }) };
    });

    await sendVerificationCode(user.id, user.email, language);

    return authJson({ token, user: toUserObject(user) }, 201);
  } catch (error) {
    if (isUniqueViolation(error)) {
      return emailTaken();
    }
    throw error;
  }
}
