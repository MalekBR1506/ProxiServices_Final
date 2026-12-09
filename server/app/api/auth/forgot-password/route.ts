import { after } from 'next/server';

import { validationError } from '@/lib/api-error';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { issueResetCode, resetLimiters } from '@/lib/auth/reset-password';
import { rateLimited } from '@/lib/auth/reset-responses';
import { sendCode } from '@/lib/mail';
import { clientIp } from '@/lib/rate-limit';
import { forgotPasswordSchema } from '@/lib/validation/password-reset';

// Public route: ask for a 6-digit code to reset a password. ALWAYS answers 200 { ok: true } for a
// well-formed request, whether the email has an account or not, so it does not tell who has one.
// 400 VALIDATION_ERROR for a malformed body, 429 RATE_LIMITED after 5 requests in 15 minutes per IP
// address or per email. See docs/api-contract.md, "Forgot password".
export async function POST(request: Request) {
  const byIp = resetLimiters.forgotByIp.check(clientIp(request));
  if (!byIp.allowed) return rateLimited(byIp.retryAfterSeconds);

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;

  const parsed = forgotPasswordSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);
  const { email, language } = parsed.data;

  const byEmail = resetLimiters.forgotByEmail.check(email);
  if (!byEmail.allowed) return rateLimited(byEmail.retryAfterSeconds);

  const issued = await issueResetCode(email);

  // The email is sent AFTER the answer. Sending takes seconds, and only an email that has an account
  // is sent: if the answer waited for it, its delay would tell who has an account. A failure is
  // logged, never shown: the answer is the same either way.
  if (issued) {
    after(async () => {
      try {
        await sendCode(issued.email, issued.code, 'PASSWORD_RESET', language);
      } catch (error) {
        console.error(
          '[forgot-password] the code could not be sent:',
          error instanceof Error ? error.message : 'unknown error',
        );
      }
    });
  }

  return authJson({ ok: true }, 200);
}
