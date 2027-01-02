import { describe, expect, it } from 'vitest';

import {
  MAX_BODY_BYTES,
  isBodyTooLarge,
  isOriginAllowed,
  isUpload,
  parseAllowedOrigins,
  payloadTooLarge,
  withSecurityHeaders,
} from '@/lib/http/security';

const EXPO_WEB = 'http://localhost:8081';

describe('security headers', () => {
  it('adds the three headers to any response', () => {
    const response = withSecurityHeaders(Response.json({ ok: true }), null, []);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
  });
});

describe('CORS', () => {
  it('reads a comma separated list and ignores spaces, empty items and a final slash', () => {
    expect(parseAllowedOrigins(` ${EXPO_WEB}/ , ,https://app.example.com`)).toEqual([
      EXPO_WEB,
      'https://app.example.com',
    ]);
    expect(parseAllowedOrigins(undefined)).toEqual([]);
    expect(parseAllowedOrigins('')).toEqual([]);
  });

  it('sends no CORS header when nothing is configured', () => {
    const response = withSecurityHeaders(Response.json({}), EXPO_WEB, []);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('sends no CORS header to an origin that is not in the list, or with no origin', () => {
    const allowed = [EXPO_WEB];
    expect(isOriginAllowed('https://evil.example', allowed)).toBe(false);
    expect(isOriginAllowed(null, allowed)).toBe(false);
    const response = withSecurityHeaders(Response.json({}), 'https://evil.example', allowed);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers an allowed origin with its own origin, never with *', () => {
    const response = withSecurityHeaders(Response.json({}), EXPO_WEB, [EXPO_WEB]);
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(EXPO_WEB);
    expect(response.headers.get('Access-Control-Allow-Headers')).toContain('Authorization');
    expect(response.headers.get('Vary')).toBe('Origin');
  });
});

describe('body size limit', () => {
  it('refuses a POST, PUT or PATCH that declares more than 1 MB', () => {
    const tooBig = String(MAX_BODY_BYTES + 1);
    for (const method of ['POST', 'PUT', 'PATCH']) {
      expect(isBodyTooLarge(method, tooBig)).toBe(true);
    }
  });

  it('accepts a body of exactly 1 MB or less', () => {
    expect(isBodyTooLarge('POST', String(MAX_BODY_BYTES))).toBe(false);
    expect(isBodyTooLarge('POST', '120')).toBe(false);
  });

  it('does not measure a request with no length, a bad length, or no body method', () => {
    expect(isBodyTooLarge('POST', null)).toBe(false);
    expect(isBodyTooLarge('POST', 'abc')).toBe(false);
    expect(isBodyTooLarge('GET', '99999999')).toBe(false);
    expect(isBodyTooLarge('DELETE', '99999999')).toBe(false);
  });

  it('lets a multipart/form-data upload be big: the route checks its own files', () => {
    expect(isBodyTooLarge('POST', '5000000', 'multipart/form-data; boundary=----abc')).toBe(false);
    expect(isBodyTooLarge('POST', '5000000', 'Multipart/Form-Data')).toBe(false);
    expect(isUpload('multipart/form-data; boundary=x')).toBe(true);
    expect(isUpload('application/json')).toBe(false);
    expect(isUpload(null)).toBe(false);
  });

  it('still limits every other type of body, and a type that only looks like an upload', () => {
    expect(isBodyTooLarge('POST', '5000000', 'application/json')).toBe(true);
    expect(isBodyTooLarge('POST', '5000000', 'text/plain')).toBe(true);
    expect(isBodyTooLarge('POST', '5000000', null)).toBe(true);
    expect(isBodyTooLarge('POST', '5000000', 'application/json; x=multipart/form-data')).toBe(true);
    expect(isBodyTooLarge('POST', '5000000', 'multipart/mixed')).toBe(true);
  });

  it('answers 413 with the usual error shape', async () => {
    const response = payloadTooLarge();
    expect(response.status).toBe(413);
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });
});
