import { after } from 'next/server';

import { validationError, validationErrorResponse } from '@/lib/api-error';
import { requireUser, signToken } from '@/lib/auth';
import { sendPasswordChanged } from '@/lib/mail';
import { changePassword, changePasswordLimiter } from '@/lib/auth/change-password';
import { toUserObject } from '@/lib/auth/current-user';
import { readJsonObject } from '@/lib/auth/request';
import { rateLimited, SAME_PASSWORD } from '@/lib/auth/reset-responses';
import { authJson } from '@/lib/auth/responses';
import { changePasswordSchema } from '@/lib/validation/change-password';

// Logged-in route: replace the password. Body { currentPassword, newPassword }. Answers 200
// { token, user } (the other sessions are over, this token replaces the caller's one), 400
// VALIDATION_ERROR (a malformed body, or fields.currentPassword when it is wrong: not a 401, which
// would log the app out), 401 UNAUTHENTICATED or 429 RATE_LIMITED after 5 tries in 15 minutes.
// See docs/api-contract.md, "Change password".
export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;

  const parsed = changePasswordSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  const limit = changePasswordLimiter.check(auth.user.id);
  if (!limit.allowed) return rateLimited(limit.retryAfterSeconds);

  const result = await changePassword(auth.user.id, parsed.data);
  if (result.kind === 'wrong-password') {
    return validationErrorResponse({ currentPassword: 'Wrong password' });
  }

  if (result.kind === 'same-password') {
    return validationErrorResponse({ newPassword: SAME_PASSWORD });
  }

  // The alert is sent after the answer (like the codes of the other routes), and a failure never
  // cancels the change: the password is already changed. It is only logged, without the address.
  const { email } = auth.user;
  const { language } = parsed.data;
  after(async () => {
    try {
      await sendPasswordChanged(email, language);
    } catch (error) {
      console.error(
        '[mail] the password changed alert was not sent',
        error instanceof Error ? error.message : error,
      );
    }
  });

  // Signed after the change, so it is not one of the sessions that just ended.
  const token = await signToken({ userId: auth.user.id, role: auth.user.role });
  return authJson({ token, user: toUserObject(auth.user) }, 200);
}
