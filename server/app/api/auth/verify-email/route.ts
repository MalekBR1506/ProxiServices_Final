import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { toUserObject } from '@/lib/auth/current-user';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { invalidCode, rateLimited } from '@/lib/auth/reset-responses';
import { verifyEmail, verifyLimiters } from '@/lib/auth/verify-email';
import { clientIp } from '@/lib/rate-limit';
import { verifyEmailSchema } from '@/lib/validation/verify-email';

// Private route (any logged-in user): verify the email with the 6-digit code that was sent to it.
// Answers 200 { user } with emailVerified true (also when it was verified already, and nothing is
// checked then), 400 INVALID_CODE with the same message for a wrong, expired or used code, 400
// VALIDATION_ERROR, 401, or 429 RATE_LIMITED after 5 requests in 15 minutes per IP address or per user.
// A code can be tried 5 times. See docs/api-contract.md, "Verify email".
export async function POST(request: Request) {
  const byIp = verifyLimiters.verifyByIp.check(clientIp(request));
  if (!byIp.allowed) return rateLimited(byIp.retryAfterSeconds);

  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const byUser = verifyLimiters.verifyByUser.check(user.id);
  if (!byUser.allowed) return rateLimited(byUser.retryAfterSeconds);

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;
  const parsed = verifyEmailSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  if (user.emailVerifiedAt !== null) return authJson({ user: toUserObject(user) }, 200);

  const result = await verifyEmail(user.id, parsed.data.code);
  if (result.kind === 'invalid-code') return invalidCode();

  return authJson(
    { user: toUserObject({ ...user, emailVerifiedAt: result.emailVerifiedAt }) },
    200,
  );
}
