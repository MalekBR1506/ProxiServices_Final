// Reads the login token of a request: the `Authorization: Bearer <token>` header.
//
// Returns the token, or null when there is none to read: no header, another scheme (Basic ...), no
// token after the scheme, or spaces inside the token. The scheme is case-insensitive ("Bearer",
// "bearer") and spaces around the value are ignored. It does not check the token itself: give it to
// verifyToken (lib/auth/session.ts).
export function getBearerToken(request: Request): string | null {
  const header = request.headers.get('authorization');
  if (header === null) return null;

  // "Bearer", one or more spaces, then a token with no space in it, and nothing else.
  const match = /^Bearer +(\S+)$/i.exec(header.trim());
  return match ? match[1] : null;
}
