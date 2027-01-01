import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

import type { VerificationPurpose } from '../../app/generated/prisma/client';
import { CODE_VALID_MINUTES } from '../mail';

// The 6-digit codes sent by email (forgot password now, email verification later). Shared by the
// routes that create a code and the routes that check one.

export const CODE_TTL_MS = CODE_VALID_MINUTES * 60 * 1000;
// A code can be tried this many times; after that it is dead, even if the next guess would be right.
export const MAX_CODE_ATTEMPTS = 5;
export const CODE_PATTERN = /^\d{6}$/;

// 000000 to 999999, uniform (randomInt has no modulo bias), with the leading zeros kept.
export function generateCode(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, '0');
}

const MIN_SECRET_LENGTH = 32;

// Why a keyed hash and not bcrypt or a plain SHA-256: a code has only a million values, so a plain
// hash of it is found in a few seconds by anybody who reads the database. The key (JWT_SECRET, which
// is not in the database) is what stops that. The user and the purpose are part of the message, so a
// stored hash is good for one user and one use only. Read at each use, like the secret of the tokens.
function hmac(userId: string, purpose: VerificationPurpose, code: string): Buffer {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < MIN_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET is not set or is shorter than ${MIN_SECRET_LENGTH} characters. See server/.env.example.`,
    );
  }
  return createHmac('sha256', secret)
    .update(`verification-code:${purpose}:${userId}:${code}`)
    .digest();
}

// What is stored in VerificationCode.codeHash (hex, 64 characters).
export function hashCode(userId: string, purpose: VerificationPurpose, code: string): string {
  return hmac(userId, purpose, code).toString('hex');
}

// Constant time, so the answer time does not tell how many digits were right. False for a stored
// value that is not a hash of the right size.
export function verifyCode(
  userId: string,
  purpose: VerificationPurpose,
  code: string,
  storedHash: string,
): boolean {
  const stored = Buffer.from(storedHash, 'hex');
  const given = hmac(userId, purpose, code);
  return stored.length === given.length && timingSafeEqual(stored, given);
}
