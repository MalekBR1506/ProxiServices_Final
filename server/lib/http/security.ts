// Security rules for every /api response: headers, CORS and the size of a request body. The rules are
// plain functions so they can be tested; proxy.ts applies them.

export const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
} as const;

// A JSON body larger than this is refused with a 413.
export const MAX_BODY_BYTES = 1024 * 1024;

// Routes that receive photos or other files. They are not limited to 1 MB here: they check the size of
// their own files. (A route that does not exist yet is harmless in this list.)
const UPLOAD_PATHS = [/^\/api\/bookings\/[^/]+\/photos\/?$/, /^\/api\/provider\/photos\/?$/];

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

export function isUploadPath(pathname: string): boolean {
  return UPLOAD_PATHS.some((pattern) => pattern.test(pathname));
}

// True when the request declares a body that is too big. Only the declared Content-Length is checked:
// a request sent in chunks has none and is not measured.
export function isBodyTooLarge(method: string, pathname: string, contentLength: string | null) {
  if (!BODY_METHODS.has(method.toUpperCase()) || isUploadPath(pathname)) return false;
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
