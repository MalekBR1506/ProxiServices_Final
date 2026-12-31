import { validationError } from '@/lib/api-error';
import { requireUser } from '@/lib/auth';
import { createTtlCache, searchKey } from '@/lib/geo/place-cache';
import {
  isPhotonFallback,
  PlaceSearchError,
  roundNear,
  searchPlaces,
  type PlaceResult,
} from '@/lib/geo/places';
import { rateLimit } from '@/lib/geo/rate-limit';
import { placeSearchSchema } from '@/lib/validation/geo';

// Any logged-in user: search a place in Tunisia by its name, for the map picker (the address of a
// booking, the zone of a provider). Answers 200 { results: [{ name, label, latitude, longitude, kind, source }] },
// best first, at most 8, in the language asked (`language`, default fr). See docs/api-contract.md,
// "Search places".
//  - 400 VALIDATION_ERROR: `q` is missing, has fewer than 2 or more than 100 characters, `language`
//    is not fr, en or ar, or only one of `lat` and `lng` is given.
//  - 401 UNAUTHENTICATED: no login.
//  - 429 RATE_LIMITED: more than 30 searches in one minute by the same user; wait `Retry-After` seconds.
//  - 502 PLACE_SEARCH_UNAVAILABLE: the search service does not answer. Nothing about it is shown.

const LIMIT_PER_MINUTE = 30;
const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX_ENTRIES = 500;
const cache = createTtlCache<PlaceResult[]>({ ttlMs: CACHE_TTL_MS, maxEntries: CACHE_MAX_ENTRIES });

export async function GET(request: Request) {
  const auth = await requireUser(request);
  if (auth instanceof Response) return auth;

  const query = placeSearchSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!query.success) return noStore(validationError(query.error));

  // Every request counts, also the ones the cache answers: the limit protects the server too.
  const limited = rateLimit(`geo-search:${auth.user.id}`, {
    limit: LIMIT_PER_MINUTE,
    windowMs: 60_000,
  });
  if (!limited.ok) {
    return Response.json(
      { error: { code: 'RATE_LIMITED', message: 'Too many searches, try again in a moment.' } },
      {
        status: 429,
        headers: { 'Cache-Control': 'no-store', 'Retry-After': String(limited.retryAfterSeconds) },
      },
    );
  }

  const { q, language = 'fr', lat, lng } = query.data;
  // Where the person is looking: rounded here, so the services and the cache only see about 1 km.
  const near = lat !== undefined && lng !== undefined ? roundNear(lat, lng) : undefined;
  const key = searchKey(q, language, near);
  let results = cache.get(key);
  if (results === undefined) {
    try {
      results = await searchPlaces(q, language, near);
    } catch (error) {
      if (!(error instanceof PlaceSearchError)) throw error;
      return Response.json(
        {
          error: {
            code: 'PLACE_SEARCH_UNAVAILABLE',
            message: 'The place search is not available. Try again later.',
          },
        },
        { status: 502, headers: { 'Cache-Control': 'no-store' } },
      );
    }
    // TomTom is set but Photon answered: TomTom was slow or failed this time. Keep nothing (here or on the
    // phone), so the next try asks TomTom again instead of repeating the fallback for minutes.
    if (isPhotonFallback(results)) {
      return Response.json({ results }, { headers: { 'Cache-Control': 'no-store' } });
    }
    cache.set(key, results);
  }

  return Response.json({ results }, { headers: { 'Cache-Control': 'private, max-age=300' } });
}

function noStore(response: Response): Response {
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
