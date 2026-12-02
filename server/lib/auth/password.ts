import bcrypt from 'bcryptjs';

// Same cost as the demo accounts of the seed (server/prisma/seed.ts), so their stored hashes verify
// with verifyPassword. Raising it later only affects new hashes: old hashes keep verifying.
export const BCRYPT_COST = 10;

// bcrypt only uses the first 72 bytes of a password. The registration rules (M6) must limit the
// length of a password to 72 bytes, otherwise two long passwords with the same start would be equal.
export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}

// Resolves to false for a wrong password and also for a stored hash that is empty or malformed:
// it never throws because of the data it is given.
export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}
