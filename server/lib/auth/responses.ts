// Responses of the auth routes. Every one of them is `no-store`: a token or a user must never be
// kept in a cache. Errors have the shape of docs/api-contract.md: { error: { code, message } }.
// (Validation errors come from lib/api-error.ts.)
const NO_STORE = { 'Cache-Control': 'no-store' };

export function authJson(body: unknown, status: number): Response {
  return Response.json(body, { status, headers: NO_STORE });
}

export function authError(
  status: 401 | 403 | 409,
  code:
    'ACCOUNT_SUSPENDED' | 'EMAIL_TAKEN' | 'FORBIDDEN' | 'INVALID_CREDENTIALS' | 'UNAUTHENTICATED',
  message: string,
): Response {
  return authJson({ error: { code, message } }, status);
}

export function emailTaken(): Response {
  return authError(409, 'EMAIL_TAKEN', 'This email is already registered.');
}

// 401 for a route that needs a logged-in user. The same answer whatever is wrong with the token
// (missing, malformed, expired, bad signature, deleted user): it must not help to guess. The
// WWW-Authenticate header tells the client that a Bearer token is expected.
export function unauthenticated(): Response {
  return Response.json(
    { error: { code: 'UNAUTHENTICATED', message: 'Not logged in.' } },
    { status: 401, headers: { ...NO_STORE, 'WWW-Authenticate': 'Bearer' } },
  );
}

// 403 for a logged-in user whose role is not allowed to do this. (A user who is not logged in gets
// unauthenticated(), a 401, not this.)
export function forbidden(): Response {
  return authError(403, 'FORBIDDEN', "You don't have access to this.");
}

// 403 for a provider that an admin suspended, at login. It is only sent after the password was
// checked, so it does not tell who has an account. (A token that was issued before the suspension gets
// the usual 401 UNAUTHENTICATED: see getCurrentUser.)
export function accountSuspended(): Response {
  return authError(403, 'ACCOUNT_SUSPENDED', 'This account is suspended.');
}

// The same answer for an unknown email and for a wrong password: it must not tell who has an account.
export function invalidCredentials(): Response {
  return authError(401, 'INVALID_CREDENTIALS', 'Wrong email or password.');
}
