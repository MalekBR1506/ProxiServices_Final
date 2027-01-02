// Security rules for every /api response: headers, CORS and the size of a request body. The rules are
// plain functions so they can be tested; proxy.ts applies them.

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
} as const;

// A JSON body larger than this is refused with a 413.
export const MAX_BODY_BYTES = 1024 * 1024;

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

const CORS_METHODS = 'GET, POST, PUT, PATCH, DELETE, OPTIONS';
const CORS_HEADERS = 'Authorization, Content-Type';
const CORS_MAX_AGE_SECONDS = '600';

// The app is native (Expo Go) and does not need CORS. Only the origins in CORS_ALLOWED_ORIGINS
// (comma separated, for example the Expo web origin) may call the API from a browser.
export function parseAllowedOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter((origin) => origin !== '');
}

export function isOriginAllowed(origin: string | null, allowed: string[]): origin is string {
  return origin !== null && allowed.includes(origin);
}

export function corsHeaders(origin: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': CORS_METHODS,
    'Access-Control-Allow-Headers': CORS_HEADERS,
    'Access-Control-Max-Age': CORS_MAX_AGE_SECONDS,
    Vary: 'Origin',
  };
}

// A file upload: the avatars and the voice messages are sent as multipart/form-data. Those routes check
// the size of their own files, so the 1 MB limit of a JSON body does not apply to them.
export function isUpload(contentType: string | null): boolean {
  return contentType !== null && /^\s*multipart\/form-data\s*(;|$)/i.test(contentType);
}

// True when the request declares a body that is too big. Only the declared Content-Length is checked:
// a request sent in chunks has none and is not measured.
export function isBodyTooLarge(
  method: string,
  contentLength: string | null,
  contentType: string | null = null,
) {
  if (!BODY_METHODS.has(method.toUpperCase()) || isUpload(contentType)) return false;
  if (contentLength === null || !/^\d+$/.test(contentLength)) return false;
  return Number(contentLength) > MAX_BODY_BYTES;
}

export function payloadTooLarge(): Response {
  return Response.json(
    { error: { code: 'PAYLOAD_TOO_LARGE', message: 'The request body is too large (1 MB max).' } },
    { status: 413 },
  );
}

// Adds the security headers, and the CORS headers when the origin is allowed.
export function withSecurityHeaders(
  response: Response,
  origin: string | null,
  allowed: string[],
): Response {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) response.headers.set(name, value);
  if (isOriginAllowed(origin, allowed)) {
    for (const [name, value] of Object.entries(corsHeaders(origin))) {
      response.headers.set(name, value);
    }
  }
  return response;
}
