import { NextResponse, type NextRequest } from 'next/server';

import {
  isBodyTooLarge,
  isOriginAllowed,
  parseAllowedOrigins,
  payloadTooLarge,
  withSecurityHeaders,
} from '@/lib/http/security';

// Runs before every /api request (Next.js 16 calls "middleware" a proxy): security headers on every
// answer, CORS for the origins of CORS_ALLOWED_ORIGINS only, and a 1 MB limit on JSON bodies.
export function proxy(request: NextRequest) {
  const allowed = parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS);
  const origin = request.headers.get('origin');

  // The answer to a browser's preflight request; an origin that is not allowed gets no CORS headers.
  if (request.method === 'OPTIONS' && isOriginAllowed(origin, allowed)) {
    return withSecurityHeaders(new NextResponse(null, { status: 204 }), origin, allowed);
  }

  if (
    isBodyTooLarge(
      request.method,
      request.headers.get('content-length'),
      request.headers.get('content-type'),
    )
  ) {
    return withSecurityHeaders(payloadTooLarge(), origin, allowed);
  }

  return withSecurityHeaders(NextResponse.next(), origin, allowed);
}

export const config = { matcher: '/api/:path*' };
