import { describe, expect, it } from 'vitest';

import { BCRYPT_COST, hashPassword, verifyPassword } from '../../lib/auth/password';

const password = 'Demo1234';

describe('hashPassword', () => {
  it('returns a bcrypt hash that is not the password', async () => {
    const hash = await hashPassword(password);

    expect(hash).not.toBe(password);
    expect(hash).not.toContain(password);
    // $2a$ / $2b$ + two digit cost + 53 characters of salt and hash = 60 characters.
    expect(hash).toMatch(/^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/);
    expect(hash.startsWith(`$2a$${BCRYPT_COST}$`) || hash.startsWith(`$2b$${BCRYPT_COST}$`)).toBe(
      true,
    );
  });

  it('gives two different hashes for the same password (random salt)', async () => {
    const first = await hashPassword(password);
    const second = await hashPassword(password);

    expect(first).not.toBe(second);
    expect(await verifyPassword(password, first)).toBe(true);
    expect(await verifyPassword(password, second)).toBe(true);
  });
});

describe('verifyPassword', () => {
  it('returns true for the right password', async () => {
    const hash = await hashPassword(password);

    expect(await verifyPassword(password, hash)).toBe(true);
  });

  it('returns false for a wrong password', async () => {
    const hash = await hashPassword(password);

    expect(await verifyPassword('demo1234', hash)).toBe(false);
    expect(await verifyPassword('Demo12345', hash)).toBe(false);
    expect(await verifyPassword('', hash)).toBe(false);
  });

  it('returns false, without throwing, when the stored hash is empty or malformed', async () => {
    expect(await verifyPassword(password, '')).toBe(false);
    expect(await verifyPassword(password, 'not-a-hash')).toBe(false);
    expect(await verifyPassword(password, '$2a$10$too-short')).toBe(false);
  });
});
