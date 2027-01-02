// How long a car needs to go from one place to another (TomTom Routing API, travel mode car). It is the
// base of the "is the provider free" check of the booking: a provider needs time to get from one job to
// the next.
//
// The key is `TOMTOM_API_KEY` (server only, never in the app, never in a log). It is part of the URL that
// TomTom wants, so the URL is never put in an error or a log.
//
// This function never throws: when there is no key, TomTom is too slow (3 s), over its limit, down, or
// answers something unexpected, the answer is a fixed 20 minutes, so the booking is never blocked by the
// routing service.

export type TravelPoint = Readonly<{ latitude: number; longitude: number }>;

// `fallback` is true when the duration is not from TomTom.
export type TravelTime = Readonly<{ minutes: number; fallback: boolean }>;

export const FALLBACK_TRAVEL_MINUTES = 20;
export const ROUTING_TIMEOUT_MS = 3000;

const ROUTING_URL = 'https://api.tomtom.com/routing/1/calculateRoute/';

const apiKey = (): string => (process.env.TOMTOM_API_KEY ?? '').trim();

const fallbackTime = (): TravelTime => ({ minutes: FALLBACK_TRAVEL_MINUTES, fallback: true });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const isPoint = (point: TravelPoint): boolean =>
  Number.isFinite(point.latitude) &&
  Number.isFinite(point.longitude) &&
  Math.abs(point.latitude) <= 90 &&
  Math.abs(point.longitude) <= 180;

// TomTom wants "latitude,longitude" for each end, joined by ":". Six decimals is about 10 cm.
const coordinates = (point: TravelPoint): string =>
  `${point.latitude.toFixed(6)},${point.longitude.toFixed(6)}`;

// The seconds of the first route of the answer, or null when the answer is not what was expected.
function secondsOf(body: unknown): number | null {
  if (!isRecord(body) || !Array.isArray(body.routes)) return null;
  const route: unknown = body.routes[0];
  if (!isRecord(route) || !isRecord(route.summary)) return null;
  const seconds = route.summary.travelTimeInSeconds;
  return typeof seconds === 'number' && Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
}

// The time by car between two places, rounded up to whole minutes (at least 1). `departAt` is the moment
// of the departure: TomTom then uses the usual traffic of that day and hour. Without it, the traffic of
// now is used.
export async function travelTime(
  from: TravelPoint,
  to: TravelPoint,
  departAt?: Date,
): Promise<TravelTime> {
  const key = apiKey();
  if (key === '' || !isPoint(from) || !isPoint(to)) return fallbackTime();

  const url = new URL(`${ROUTING_URL}${coordinates(from)}:${coordinates(to)}/json`);
  url.searchParams.set('travelMode', 'car');
  url.searchParams.set('traffic', 'true');
  if (departAt !== undefined && Number.isFinite(departAt.getTime())) {
    url.searchParams.set('departAt', departAt.toISOString());
  }
  url.searchParams.set('key', key);

  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(ROUTING_TIMEOUT_MS),
    });
    if (!response.ok) return fallbackTime();
    const seconds = secondsOf(await response.json());
    if (seconds === null) return fallbackTime();
    return { minutes: Math.max(1, Math.ceil(seconds / 60)), fallback: false };
  } catch {
    // Timeout, network error or an answer that is not JSON: nothing of the error is kept (it may hold the URL).
    return fallbackTime();
  }
}
