import { authJson } from './responses';

// Answers of the forgot password and reset password routes (docs/api-contract.md).

// 400: the code is wrong, expired, already used, or there is no code for this email. One answer for
// all of them, so it does not help to find out who has an account or what is wrong.
export function invalidCode(): Response {
  return authJson(
    { error: { code: 'INVALID_CODE', message: 'The code is wrong or has expired.' } },
    400,
  );
}

// The message of fields.newPassword when the new password is the current one.
export const SAME_PASSWORD = 'Must be different from the current password';

// 429: too many requests. `Retry-After` says in how many seconds to try again.
export function rateLimited(retryAfterSeconds: number): Response {
  return Response.json(
    { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again later.' } },
    {
      status: 429,
      headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retryAfterSeconds) },
    },
  );
}
