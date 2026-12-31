import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { createTtlCache, pointKey } from '@/lib/geo/place-cache';
import { PlaceSearchError, placeAt, type PlaceResult } from '@/lib/geo/places';
import { rateLimit } from '@/lib/geo/rate-limit';
import { placeAtSchema } from '@/lib/validation/geo';

// Any logged-in user: the place of a point, for the map picker (the name shown under a pin placed by
// hand). Answers 200 { place: { name, label, latitude, longitude, kind, source } | null }: `null` when the
// point is not in Tunisia or has no named area. See docs/api-contract.md, "Detect a place".
//  - 400 VALIDATION_ERROR: `lat` or `lng` is missing, not a number or out of range, or `language` is
//    not fr, en or ar.
//  - 401 UNAUTHENTICATED: no login.
//  - 429 RATE_LIMITED: more than 30 requests in one minute by the same user; wait `Retry-After` seconds.
//  - 502 PLACE_SEARCH_UNAVAILABLE: the place service does not answer.
// Only the point is sent to the service: nothing about the user.

const LIMIT_PER_MINUTE = 30;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 500;
const cache = createTtlCache<PlaceResult | null>({
  ttlMs: CACHE_TTL_MS,
  maxEntries: CACHE_MAX_ENTRIES,
});

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const query = placeAtSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return noStore(validationError(query.error));

  const limited = rateLimit(`geo-place:${auth.user.id}`, {
    limit: LIMIT_PER_MINUTE,
    windowMs: 60_000,
  });
  if (!limited.ok) {
    return Response.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again in a moment.' } },
      {
        status: 429,
        headers: { 'Cache-Control': 'no-store', 'Retry-After': String(limited.retryAfterSeconds) },
      },
    );
  }

  const { lat, lng, language = 'fr' } = query.data;
  const key = pointKey(lat, lng, language);
  let place = cache.get(key);
  if (place === undefined) {
    try {
      place = await placeAt(lat, lng, language);
    } catch (error) {
      if (!(error instanceof PlaceSearchError)) throw error;
      return Response.json(
        {
          error: {
            code: 'PLACE_SEARCH_UNAVAILABLE',
            message: 'The place service is not available. Try again later.',
          },
        },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    cache.set(key, place);
  }

  return Response.json({ place }, { headers: { 'Cache-Control': 'private, max-age=300' } });
}

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
