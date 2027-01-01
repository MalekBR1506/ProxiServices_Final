import { jwtVerify, SignJWT } from 'jose';

import type { Role } from '../../app/generated/prisma/client';

// Login tokens: a signed JWT (HS256) that says who the user is (`sub` = user id) and which role they
// have. The secret comes from JWT_SECRET (server/.env.example). A token is valid for 30 days: the app asks
// for a new one at each start (POST /api/auth/refresh), so a user who opens the app at least once a month
// stays logged in, and one who does not is logged out after 30 days without use.
const ALGORITHM = 'HS256';
const EXPIRES_IN = '30d';
// A token younger than this is not replaced when the app asks for a new one.
export const RENEW_AFTER_SECONDS = 24 * 60 * 60;
const MIN_SECRET_LENGTH = 32;

// Roles a token may carry. Typed with the Prisma enum, so a role that does not exist is a type error.
// A role that is not in this list (for example a new one added later) is refused until it is added here.
const ROLES: readonly Role[] = ['CLIENT', 'PROVIDER', 'ADMIN'];

export type Session = { userId: string; role: Role };

// Read at each use (not cached) so a configuration problem shows up as a clear error and tests can
// change the value. It throws instead of returning null: a missing secret is a server problem, not
// a bad token.
function getSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET is not set. Add it to server/.env (see server/.env.example).');
  }
  if (secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET is too short (${secret.length} characters): it must be at least ${MIN_SECRET_LENGTH}. See server/.env.example.`,
    );
  }
  return new TextEncoder().encode(secret);
}

export async function signToken({ userId, role }: Session): Promise<string> {
  return new SignJWT({ role })
    .setProtectedHeader({ alg: ALGORITHM })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(EXPIRES_IN)
    .sign(getSecret());
}

function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

// What a valid token says: who and which role (a Session), and WHEN it was issued.
// `issuedAt` is the `iat` claim in whole seconds, or null when the token has none (signToken always
// sets it; a token without it is still signed by us, but its age is unknown).
export type TokenInfo = Session & { issuedAt: number | null };

// Returns what a valid token says, or null for any token problem: tampered, expired, malformed, signed
// with another secret or another algorithm, or with missing or unknown claims. It only throws when
// JWT_SECRET itself is missing or too short. getCurrentUser uses `issuedAt` to end the sessions that
// began before a password change.
export async function readToken(token: string): Promise<TokenInfo | null> {
  const secret = getSecret();
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: [ALGORITHM] });
    if (typeof payload.sub !== 'string' || payload.sub === '' || !isRole(payload.role)) {
      return null;
    }
    const issuedAt = typeof payload.iat === 'number' ? payload.iat : null;
    return { userId: payload.sub, role: payload.role, issuedAt };
  } catch {
    return null;
  }
}

// Like verifyToken, and also says when the token was issued (`iat`, in seconds), for the routes that
// renew a token. null for any token problem, and for a token with no issue date.
export async function verifyTokenWithAge(
  token: string,
): Promise<(Session & { issuedAt: number }) | null> {
  const secret = getSecret();
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: [ALGORITHM] });
    if (typeof payload.sub !== 'string' || payload.sub === '' || !isRole(payload.role)) {
      return null;
    }
    if (typeof payload.iat !== 'number') return null;
    return { userId: payload.sub, role: payload.role, issuedAt: payload.iat };
  } catch {
    return null;
  }
}

// True when a token issued at `issuedAt` (seconds) is old enough to be replaced.
export function shouldRenew(issuedAt: number, now: Date = new Date()): boolean {
  return Math.floor(now.getTime() / 1000) - issuedAt >= RENEW_AFTER_SECONDS;
}

// Same as readToken, without the date: the session of a valid token, or null.
export async function verifyToken(token: string): Promise<Session | null> {
  const info = await readToken(token);
  return info === null ? null : { userId: info.userId, role: info.role };
}
