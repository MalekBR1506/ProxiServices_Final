// Public helpers of the auth library. Routes import from here:
//   import { getCurrentUser, hashPassword, signToken } from '@/lib/auth';
//
// Note: this file also loads the Prisma client (through getCurrentUser), which needs DATABASE_URL.
// A test that only needs one helper can import its file directly, for example
// '../../lib/auth/password'.
export { getBearerToken } from './bearer';
export { getCurrentUser } from './current-user';
export type { CurrentUser } from './current-user';
export { requireRole, requireUser } from './guards';
export type { Authenticated } from './guards';
export { hashPassword, verifyPassword } from './password';
export { shouldRenew, signToken, verifyToken, verifyTokenWithAge } from './session';
export type { Session } from './session';
