import { validationError } from '@/lib/api-error';
import { signToken } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { resetLimiters, resetPassword } from '@/lib/auth/reset-password';
import { invalidCode, rateLimited } from '@/lib/auth/reset-responses';
import { clientIp } from '@/lib/rate-limit';
import { resetPasswordSchema } from '@/lib/validation/password-reset';

// Public route: set a new password with the 6-digit code that was sent by email. Answers 200
// { token, user } like the login (the user is logged in), 400 INVALID_CODE with the same message for a
// wrong, expired, used or unknown code, 400 VALIDATION_ERROR for a malformed body, 429 RATE_LIMITED
// after 5 requests in 15 minutes per IP address or per email. A code can be tried 5 times.
// See docs/api-contract.md, "Reset password".
export async function POST(request: Request) {
  const byIp = resetLimiters.resetByIp.check(clientIp(request));
  if (!byIp.allowed) return rateLimited(byIp.retryAfterSeconds);

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;

  const parsed = resetPasswordSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  const byEmail = resetLimiters.resetByEmail.check(parsed.data.email);
  if (!byEmail.allowed) return rateLimited(byEmail.retryAfterSeconds);

  const result = await resetPassword(parsed.data);
  if (result.kind === 'invalid-code') return invalidCode();

  const token = await signToken({ userId: result.user.id, role: result.user.role });
  return authJson({ token, user: result.user }, 200);
}
