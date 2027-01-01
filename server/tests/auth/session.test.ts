import { SignJWT } from 'jose';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { readToken, signToken, verifyToken } from '../../lib/auth/session';

// Fake secrets for the tests only (at least 32 characters). The CI workflow does not define JWT_SECRET.
const SECRET = 'test-secret-for-session-tests-0123456789abcdef';
const OTHER_SECRET = 'another-test-secret-for-session-tests-0123456789';
const encode = (secret: string) => new TextEncoder().encode(secret);

const session = { userId: 'user-123', role: 'CLIENT' } as const;

// Replaces one character in the middle of `part` by a different one.
function changeOneCharacter(part: string): string {
  const index = Math.floor(part.length / 2);
  const replacement = part[index] === 'A' ? 'B' : 'A';
  return part.slice(0, index) + replacement + part.slice(index + 1);
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('signToken and verifyToken', () => {
  it('gives back the same userId and role', async () => {
    const token = await signToken(session);

    expect(await verifyToken(token)).toEqual(session);
  });

  it('keeps the role of a provider', async () => {
    const token = await signToken({ userId: 'provider-9', role: 'PROVIDER' });

    expect(await verifyToken(token)).toEqual({ userId: 'provider-9', role: 'PROVIDER' });
  });

  it('is an HS256 token with sub, role, iat and a 30 day expiry', async () => {
    const token = await signToken(session);
    // The first two parts are JSON; the third one is the binary signature.
    const [header, payload] = token
      .split('.')
      .slice(0, 2)
      .map((part) => JSON.parse(Buffer.from(part, 'base64url').toString()));

    expect(header).toEqual({ alg: 'HS256' });
    expect(payload.sub).toBe('user-123');
    expect(payload.role).toBe('CLIENT');
    expect(payload.exp - payload.iat).toBe(30 * 24 * 60 * 60);
  });
});

describe('readToken: what a token says, and when it was issued', () => {
  it('gives the user, the role and the issue date in whole seconds', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:00:00.750Z'));

    const info = await readToken(await signToken(session));

    expect(info).toEqual({
      userId: 'user-123',
      role: 'CLIENT',
      issuedAt: Math.floor(Date.parse('2026-12-09T10:00:00.000Z') / 1000),
    });
    vi.useRealTimers();
  });

  it('gives null as the issue date for a signed token that has none', async () => {
    const noIat = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-123')
      .setExpirationTime('7d')
      .sign(encode(SECRET));

    expect(await readToken(noIat)).toEqual({ ...session, issuedAt: null });
  });

  it('gives null for a bad token, like verifyToken', async () => {
    expect(await readToken('garbage')).toBeNull();
    expect(await readToken('a.b.c')).toBeNull();
    const other = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-123')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(encode(OTHER_SECRET));
    expect(await readToken(other)).toBeNull();
  });

  it('verifyToken keeps its answer: the user and the role, without the date', async () => {
    expect(await verifyToken(await signToken(session))).toEqual(session);
  });

  it('rejects when JWT_SECRET is missing, like verifyToken', async () => {
    const token = await signToken(session);
    vi.stubEnv('JWT_SECRET', '');

    await expect(readToken(token)).rejects.toThrow(/JWT_SECRET is not set/);
  });
});

describe('verifyToken returns null (and never throws) for a bad token', () => {
  it('a token with one changed character in the payload', async () => {
    const [header, payload, signature] = (await signToken(session)).split('.');

    expect(
      await verifyToken([header, changeOneCharacter(payload), signature].join('.')),
    ).toBeNull();
  });

  it('a token with one changed character in the signature', async () => {
    const [header, payload, signature] = (await signToken(session)).split('.');

    expect(
      await verifyToken([header, payload, changeOneCharacter(signature)].join('.')),
    ).toBeNull();
  });

  it('an expired token (30 days and 1 second later)', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-01T10:00:00Z'));
    const token = await signToken(session);

    vi.setSystemTime(new Date('2026-12-31T10:00:01Z'));
    expect(await verifyToken(token)).toBeNull();

    // Still valid one second before it expires.
    vi.setSystemTime(new Date('2026-12-31T09:59:59Z'));
    expect(await verifyToken(token)).toEqual(session);
  });

  it('a token that was already expired when it was signed', async () => {
    const past = Math.floor(Date.now() / 1000) - 60;
    const token = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-123')
      .setIssuedAt(past - 3600)
      .setExpirationTime(past)
      .sign(encode(SECRET));

    expect(await verifyToken(token)).toBeNull();
  });

  it('a token signed with another secret', async () => {
    const token = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject('user-123')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(encode(OTHER_SECRET));

    expect(await verifyToken(token)).toBeNull();
  });

  it('a token signed with the right secret but another algorithm (HS512)', async () => {
    const token = await new SignJWT({ role: 'CLIENT' })
      .setProtectedHeader({ alg: 'HS512' })
      .setSubject('user-123')
      .setIssuedAt()
      .setExpirationTime('7d')
      .sign(encode(SECRET));

    expect(await verifyToken(token)).toBeNull();
  });

  it('an unsigned token (alg none)', async () => {
    const encodeJson = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const now = Math.floor(Date.now() / 1000);
    const token = `${encodeJson({ alg: 'none', typ: 'JWT' })}.${encodeJson({ sub: 'user-123', role: 'CLIENT', iat: now, exp: now + 3600 })}.`;

    expect(await verifyToken(token)).toBeNull();
  });

  it('a valid token without a role, with an unknown role or without a subject', async () => {
    const sign = (payload: Record<string, unknown>, subject?: string) => {
      const jwt = new SignJWT(payload)
        .setProtectedHeader({ alg: 'HS256' })
        .setIssuedAt()
        .setExpirationTime('7d');
      return (subject ? jwt.setSubject(subject) : jwt).sign(encode(SECRET));
    };

    expect(await verifyToken(await sign({}, 'user-123'))).toBeNull();
    expect(await verifyToken(await sign({ role: 'SUPERUSER' }, 'user-123'))).toBeNull();
    expect(await verifyToken(await sign({ role: 'admin' }, 'user-123'))).toBeNull(); // case counts
    expect(await verifyToken(await sign({ role: 'CLIENT' }))).toBeNull();
  });

  it('accepts a token of an admin', async () => {
    const token = await signToken({ userId: 'admin-1', role: 'ADMIN' });

    expect(await verifyToken(token)).toEqual({ userId: 'admin-1', role: 'ADMIN' });
  });

  it.each(['', 'garbage', 'a.b.c', 'only.two', '....', ' ', 'Bearer abc.def.ghi'])(
    'a garbage string (%j)',
    async (garbage) => {
      expect(await verifyToken(garbage)).toBeNull();
    },
  );
});

describe('JWT_SECRET configuration', () => {
  it('signToken throws a clear error when JWT_SECRET is missing', async () => {
    vi.stubEnv('JWT_SECRET', '');

    await expect(signToken(session)).rejects.toThrow(/JWT_SECRET is not set/);
  });

  it('verifyToken throws a clear error when JWT_SECRET is missing (it is a server problem, not a bad token)', async () => {
    const token = await signToken(session);
    vi.stubEnv('JWT_SECRET', '');

    await expect(verifyToken(token)).rejects.toThrow(/JWT_SECRET is not set/);
  });

  it('throws a clear error when JWT_SECRET is shorter than 32 characters', async () => {
    vi.stubEnv('JWT_SECRET', 'too-short-secret');

    await expect(signToken(session)).rejects.toThrow(/too short .*at least 32/);
    await expect(verifyToken('anything')).rejects.toThrow(/too short .*at least 32/);
  });

  it('accepts a secret of exactly 32 characters', async () => {
    vi.stubEnv('JWT_SECRET', 'x'.repeat(32));

    expect(await verifyToken(await signToken(session))).toEqual(session);
  });

  it('the placeholder of .env.example is refused until it is replaced', async () => {
    vi.stubEnv('JWT_SECRET', 'replace-with-a-random-secret');

    await expect(signToken(session)).rejects.toThrow(/too short/);
  });
});
