import { validationError } from '@/lib/api-error';
import { readJsonObject } from '@/lib/auth/request';
import { authJson } from '@/lib/auth/responses';
import { checkResetCode, resetLimiters } from '@/lib/auth/reset-password';
import { invalidCode, rateLimited } from '@/lib/auth/reset-responses';
import { clientIp } from '@/lib/rate-limit';
import { checkResetCodeSchema } from '@/lib/validation/password-reset';

// Public route: is this reset code right? The app asks before the new-password screen. The code is not
// used up. Answers 200 { valid: true }, 400 INVALID_CODE for every failure, 400 VALIDATION_ERROR for a
// malformed body, 429 RATE_LIMITED after 5 requests in 15 minutes per IP address.
// See docs/api-contract.md, "Check reset code".
export async function POST(request: Request) {
  const byIp = resetLimiters.checkByIp.check(clientIp(request));
  if (!byIp.allowed) return rateLimited(byIp.retryAfterSeconds);

  const read = await readJsonObject(request);
  if (!read.ok) return read.response;

  const parsed = checkResetCodeSchema.safeParse(read.body);
  if (!parsed.success) return validationError(parsed.error);

  if (!(await checkResetCode(parsed.data))) return invalidCode();
  return authJson({ valid: true }, 200);
}
