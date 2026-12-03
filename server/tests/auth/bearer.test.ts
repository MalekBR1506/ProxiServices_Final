import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getBearerToken } from '../../lib/auth/bearer';
import { signToken, verifyToken } from '../../lib/auth/session';

// A request with the given Authorization header (or none).
function requestWith(authorization?: string, extra: Record<string, string> = {}): Request {
  const headers: Record<string, string> = { ...extra };
  if (authorization !== undefined) headers.Authorization = authorization;
  return new Request('http://localhost/api/me', { headers });
}

const token = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEyMyJ9.c2lnbmF0dXJl';

describe('getBearerToken: returns the token', () => {
  it('for a standard header', () => {
    expect(getBearerToken(requestWith(`Bearer ${token}`))).toBe(token);
  });

  it.each(['Bearer', 'bearer', 'BEARER', 'bEaReR'])('with the scheme written "%s"', (scheme) => {
    expect(getBearerToken(requestWith(`${scheme} ${token}`))).toBe(token);
  });

  it('ignoring spaces around the whole value', () => {
    expect(getBearerToken(requestWith(`   Bearer ${token}   `))).toBe(token);
  });

  it('with several spaces between the scheme and the token', () => {
    expect(getBearerToken(requestWith(`Bearer     ${token}`))).toBe(token);
  });

  it('keeping the token exactly as sent (letter case included)', () => {
    expect(getBearerToken(requestWith('Bearer AbC-dEf_123.XyZ'))).toBe('AbC-dEf_123.XyZ');
  });

  it('whatever the case of the header name, and ignoring other headers', () => {
    const request = new Request('http://localhost/api/me', {
      headers: { authorization: `Bearer ${token}`, Cookie: 'a=b', 'X-Other': 'Bearer nope' },
    });

    expect(getBearerToken(request)).toBe(token);
  });
});

describe('getBearerToken: returns null', () => {
  it('when there is no Authorization header', () => {
    expect(getBearerToken(requestWith())).toBeNull();
    expect(getBearerToken(requestWith(undefined, { Cookie: 'session=abc' }))).toBeNull();
  });

  it.each([
    ['Basic', 'Basic dXNlcjpwYXNzd29yZA=='],
    ['Digest', 'Digest username="user"'],
    ['Token', `Token ${token}`],
    ['no scheme at all', token],
    ['a scheme that only starts with Bearer', `Bearerx ${token}`],
    ['the scheme glued to the token', `Bearer${token}`],
    ['a colon after the scheme', `Bearer: ${token}`],
  ])('for another scheme: %s', (_name, value) => {
    expect(getBearerToken(requestWith(value))).toBeNull();
  });

  it.each([
    ['an empty header', ''],
    ['only spaces', '    '],
    ['the scheme alone', 'Bearer'],
    ['the scheme and a trailing space', 'Bearer '],
    ['the scheme and many spaces', 'Bearer      '],
    ['a lowercase scheme alone', 'bearer'],
  ])('for an empty token: %s', (_name, value) => {
    expect(getBearerToken(requestWith(value))).toBeNull();
  });

  it.each([
    ['two words', 'Bearer abc def'],
    ['a second Bearer', `Bearer ${token} Bearer ${token}`],
    ['two headers joined by a comma', `Bearer ${token}, Bearer ${token}`],
    ['a space inside a JWT', 'Bearer eyJhbGci OiJIUzI1NiJ9.e30.c2ln'],
    ['a tab inside', 'Bearer abc\tdef'],
  ])('for a value with spaces inside the token: %s', (_name, value) => {
    expect(getBearerToken(requestWith(value))).toBeNull();
  });
});

// getBearerToken only reads the header; checking the token is verifyToken's job. Together they give
// the session of a request, which is how the routes of M6 and later will use them.
describe('getBearerToken with verifyToken', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'test-secret-for-bearer-tests-0123456789abcdef');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('gives the session of a request that carries a token from signToken', async () => {
    const signed = await signToken({ userId: 'user-123', role: 'PROVIDER' });
    const found = getBearerToken(requestWith(`bearer ${signed}`));

    expect(found).toBe(signed);
    expect(await verifyToken(found as string)).toEqual({ userId: 'user-123', role: 'PROVIDER' });
  });
});
