import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { config, proxy } from '@/proxy';

const EXPO_WEB = 'http://localhost:8081';

function request(method: string, headers: Record<string, string> = {}, path = '/api/health') {
  return new NextRequest(`http://localhost:3000${path}`, { method, headers });
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('proxy', () => {
  it('only runs on the API routes', () => {
    expect(config.matcher).toBe('/api/:path*');
  });

  it('adds the security headers and lets the request through', () => {
    const response = proxy(request('GET'));
    expect(response.status).toBe(200);
    expect(response.headers.get('x-middleware-next')).toBe('1');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Referrer-Policy')).toBe('no-referrer');
    expect(response.headers.get('X-Frame-Options')).toBe('DENY');
  });

  it('allows no origin by default', () => {
    const response = proxy(request('GET', { origin: EXPO_WEB }));
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    const preflight = proxy(request('OPTIONS', { origin: EXPO_WEB }));
    expect(preflight.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(preflight.status).not.toBe(204);
  });

  it('allows the origins of CORS_ALLOWED_ORIGINS, and answers their preflight with 204', () => {
    vi.stubEnv('CORS_ALLOWED_ORIGINS', EXPO_WEB);
    const response = proxy(request('GET', { origin: EXPO_WEB }));
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(EXPO_WEB);
    const preflight = proxy(request('OPTIONS', { origin: EXPO_WEB }));
    expect(preflight.status).toBe(204);
    expect(preflight.headers.get('Access-Control-Allow-Methods')).toContain('PATCH');
    expect(preflight.headers.get('X-Frame-Options')).toBe('DENY');
    const other = proxy(request('GET', { origin: 'https://evil.example' }));
    expect(other.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers 413 to a body over 1 MB, with the security headers', async () => {
    const response = proxy(request('POST', { 'content-length': '2000000' }, '/api/bookings'));
    expect(response.status).toBe(413);
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const body = (await response.json()) as { error: { code: string } };
    expect(body.error.code).toBe('PAYLOAD_TOO_LARGE');
  });

  it('lets a small body and a multipart upload through', () => {
    expect(proxy(request('POST', { 'content-length': '500' }, '/api/bookings')).status).toBe(200);
    const upload = request(
      'POST',
      { 'content-length': '5000000', 'content-type': 'multipart/form-data; boundary=x' },
      '/api/account/avatar',
    );
    expect(proxy(upload).status).toBe(200);
  });
});
