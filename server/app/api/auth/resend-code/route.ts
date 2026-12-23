import { after } from 'next/server';

import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { rateLimited } from '@/lib/auth/reset-responses';
import { issueVerificationCode, verifyLimiters } from '@/lib/auth/verify-email';
import { sendCode } from '@/lib/mail';
import { clientIp } from '@/lib/rate-limit';
import { resendCodeSchema } from '@/lib/validation/verify-email';

// Private route (any logged-in user): send a new 6-digit code to verify the email. The old code is
// cancelled. Answers 200 { ok: true } (also when the email is verified already, and nothing is sent),
// 400 VALIDATION_ERROR, 401, or 429 RATE_LIMITED after 5 requests in 15 minutes per IP address or per
// user. The body is optional: { "language": "fr" | "ar" | "en" }. See docs/api-contract.md,
// "Resend the code".
export async function POST(request: Request) {
  const byIp = verifyLimiters.resendByIp.check(clientIp(request));
  if (!byIp.allowed) return rateLimited(byIp.retryAfterSeconds);

  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;
  const { user } = auth;

  const byUser = verifyLimiters.resendByUser.check(user.id);
  if (!byUser.allowed) return rateLimited(byUser.retryAfterSeconds);

  // No body at all is fine: the language is then French.
  const empty = (await request.clone().text()).trim() === '';
  const read = empty ? ({ ok: true, body: {} } as const) : await readJsonObject(request);
  if (!read.ok) return read.response;
  const parsed = resendCodeSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  if (user.emailVerifiedAt !== null) return authJson({ ok: true }, 200);

  const code = await issueVerificationCode(user.id);
  // Sent AFTER the answer: sending takes seconds. A failure is logged, the user can ask again.
  after(async () => {
    try {
      await sendCode(user.email, code, 'EMAIL_VERIFY', parsed.data.language);
    } catch (error) {
      console.error(
        '[resend-code] the code could not be sent:',
        error instanceof Error ? error.message : 'unknown error',
      );
    }
  });

  return authJson({ ok: true }, 200);
}
