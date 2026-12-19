import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  CODE_PATTERN,
  CODE_TTL_MS,
  generateCode,
  hashCode,
  MAX_CODE_ATTEMPTS,
  verifyCode,
} from '../../lib/auth/code';

const SECRET = 'test-secret-for-code-tests-0123456789abcdef-0123456789';

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('generateCode', () => {
  it('always gives exactly 6 digits, leading zeros included', () => {
    const codes = Array.from({ length: 3000 }, generateCode);

    expect(codes.every((code) => CODE_PATTERN.test(code))).toBe(true);
    // With 3000 codes out of a million, some start with a zero (P of none is about 1 in 10^13).
    expect(codes.some((code) => code.startsWith('0'))).toBe(true);
  });

  it('is not a constant: codes differ from one call to the next', () => {
    const codes = new Set(Array.from({ length: 200 }, generateCode));

    expect(codes.size).toBeGreaterThan(150);
  });

  it('spreads over the whole range, not only a part of it', () => {
    const firstDigits = new Set(Array.from({ length: 2000 }, () => generateCode()[0]));

    expect(firstDigits.size).toBe(10);
  });
});

describe('hashCode and verifyCode', () => {
  it('stores a hex hash of 64 characters, never the code', () => {
    const hash = hashCode('user-1', 'PASSWORD_RESET', '123456');

    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain('123456');
  });

  it('gives the same hash for the same user, purpose and code', () => {
    expect(hashCode('user-1', 'PASSWORD_RESET', '123456')).toBe(
      hashCode('user-1', 'PASSWORD_RESET', '123456'),
    );
  });

  it('gives another hash for another code, user or purpose: a hash is good for one use only', () => {
    const base = hashCode('user-1', 'PASSWORD_RESET', '123456');

    expect(hashCode('user-1', 'PASSWORD_RESET', '123457')).not.toBe(base);
    expect(hashCode('user-2', 'PASSWORD_RESET', '123456')).not.toBe(base);
    expect(hashCode('user-1', 'EMAIL_VERIFY', '123456')).not.toBe(base);
  });

  it('depends on the secret: the database alone is not enough to find a code', () => {
    const before = hashCode('user-1', 'PASSWORD_RESET', '123456');
    vi.stubEnv('JWT_SECRET', 'another-secret-for-code-tests-0123456789abcdef-01');

    expect(hashCode('user-1', 'PASSWORD_RESET', '123456')).not.toBe(before);
  });

  it('verifies the right code and refuses a wrong one', () => {
    const hash = hashCode('user-1', 'PASSWORD_RESET', '123456');

    expect(verifyCode('user-1', 'PASSWORD_RESET', '123456', hash)).toBe(true);
    expect(verifyCode('user-1', 'PASSWORD_RESET', '123450', hash)).toBe(false);
    expect(verifyCode('user-2', 'PASSWORD_RESET', '123456', hash)).toBe(false);
    expect(verifyCode('user-1', 'EMAIL_VERIFY', '123456', hash)).toBe(false);
  });

  it.each(['', 'abc', 'zz'.repeat(32), 'ab'.repeat(31)])(
    'refuses a stored value that is not a hash of the right size: "%s"',
    (stored) => {
      expect(verifyCode('user-1', 'PASSWORD_RESET', '123456', stored)).toBe(false);
    },
  );

  it('rejects when JWT_SECRET is missing or too short: a server problem, not a wrong code', () => {
    vi.stubEnv('JWT_SECRET', '');
    expect(() => hashCode('u', 'PASSWORD_RESET', '123456')).toThrow(/JWT_SECRET/);
    vi.stubEnv('JWT_SECRET', 'short');
    expect(() => hashCode('u', 'PASSWORD_RESET', '123456')).toThrow(/JWT_SECRET/);
  });
});

describe('the limits', () => {
  it('a code lives 15 minutes and can be tried 5 times', () => {
    expect(CODE_TTL_MS).toBe(15 * 60 * 1000);
    expect(MAX_CODE_ATTEMPTS).toBe(5);
  });
});
