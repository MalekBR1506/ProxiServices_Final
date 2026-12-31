// TomTom, the first place service of the map picker (docs/api-contract.md, "Search places"). Only
// `places.ts` calls this file: it asks TomTom, turns the answer into plain hits, and the caller decides
// what to keep and falls back to Photon when `TomTomUnavailable` is thrown.
//
// The key is `TOMTOM_API_KEY` (server only, never in the app, never in a log). It is part of the URL
// that TomTom wants, so the URL is never put in an error: only a short reason.
// Not set: `isTomTomEnabled()` is false and nobody calls TomTom (CI, teammates without a key).

export type TomTomLanguage = 'fr' | 'en' | 'ar';

// One place of the answer, before the label is built. `boxMetres` is the diagonal of its bounding box:
// a street is small, a ferry line or a long road is huge.
export type TomTomHit = {
  title: string;
  street: string;
  district: string;
  town: string;
  state: string;
  latitude: number;
  longitude: number;
  kind: string;
  countryCode: string;
  boxMetres: number;
};

// TomTom, the key is missing, wrong or over its limit (403, 429), it did not answer in time or it
// answered something unexpected. The caller then uses Photon.
export class TomTomUnavailable extends Error {}

const SEARCH_URL = 'https://api.tomtom.com/search/2/search/';
const REVERSE_URL = 'https://api.tomtom.com/search/2/reverseGeocode/';
export const TOMTOM_TIMEOUT_MS = 3000;
// Candidates asked from TomTom: the caller sorts them by distance and keeps the nearest ones.
export const TOMTOM_CANDIDATES = 10;

// TomTom indexes for the suggestions: geographies (towns, districts), streets, cross streets, address ranges.
export const TOMTOM_INDEXES = 'Geo,Str,Xstr,Addr';

// The names are not translated by TomTom: it gives the local spelling. English asks for French, because
// the English of TomTom is Arabic written in Latin letters ("Shari' Jan Jourees").
const LANGUAGES: Record<TomTomLanguage, string> = { fr: 'fr-FR', en: 'fr-FR', ar: 'ar' };

export const tomTomLanguage = (language: TomTomLanguage): string => LANGUAGES[language];

const apiKey = (): string => (process.env.TOMTOM_API_KEY ?? '').trim();

export const isTomTomEnabled = (): boolean => apiKey() !== '';

type Raw = Record<string, unknown>;
const isRecord = (value: unknown): value is Raw => typeof value === 'object' && value !== null;
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

async function ask(url: URL): Promise<unknown> {
  url.searchParams.set('key', apiKey());
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TOMTOM_TIMEOUT_MS),
    });
  } catch {
    // No `cause`: it could carry the address with the key.
    throw new TomTomUnavailable('TomTom could not be reached');
  }
  if (!response.ok) throw new TomTomUnavailable(`TomTom answered ${response.status}`);
  try {
    return await response.json();
  } catch {
    throw new TomTomUnavailable('TomTom answered something unexpected');
  }
}

// "lat,lon" (TomTom writes a point of an address like this) or { lat, lon } (a search result).
function pointOf(value: unknown): { lat: number; lon: number } | null {
  if (typeof value === 'string') {
    const [lat, lon] = value.split(',').map(Number);
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  }
  if (isRecord(value) && Number.isFinite(value.lat) && Number.isFinite(value.lon)) {
    return { lat: Number(value.lat), lon: Number(value.lon) };
  }
  return null;
}

function metres(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.lat - a.lat) / 2) ** 2 +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

// A search result or a reverse answer -> a hit, or null when it has no usable point.
function toHit(item: unknown): TomTomHit | null {
  if (!isRecord(item) || !isRecord(item.address)) return null;
  const address = item.address;
  const point = pointOf(item.position);
  if (point === null) return null;

  const poi = isRecord(item.poi) ? text(item.poi.name) : '';
  const street = text(address.streetName);
  const district =
    text(address.neighbourhood) || text(address.municipalitySubdivision) || text(address.localName);
  const town = text(address.municipality);
  const title = poi || street || district || town;
  if (title === '') return null;

  const box = isRecord(address.boundingBox) ? address.boundingBox : null;
  const northEast = pointOf(box?.northEast);
  const southWest = pointOf(box?.southWest);
  return {
    title,
    street,
    district: district === title ? '' : district,
    town,
    state: text(address.countrySubdivision),
    latitude: point.lat,
    longitude: point.lon,
    kind: (text(item.type) || 'other').toLowerCase(),
    countryCode: text(address.countryCode).toUpperCase(),
    boxMetres: northEast !== null && southWest !== null ? metres(northEast, southWest) : 0,
  };
}

// The places TomTom suggests for what is typed, in Tunisia, best first. Throws TomTomUnavailable.
export async function tomTomSearch(
  query: string,
  language: TomTomLanguage,
  near?: Readonly<{ latitude: number; longitude: number }>,
): Promise<TomTomHit[]> {
  const url = new URL(`${SEARCH_URL}${encodeURIComponent(query)}.json`);
  url.searchParams.set('typeahead', 'true');
  url.searchParams.set('countrySet', 'TN');
  // Places, streets and addresses only: no shops, banks or cafés. They are many, they carry the words of
  // a street in their name, and sorted by distance they would push the right place out of the list.
  url.searchParams.set('idxSet', TOMTOM_INDEXES);
  url.searchParams.set('language', tomTomLanguage(language));
  url.searchParams.set('limit', String(TOMTOM_CANDIDATES));
  // `lat` and `lon` WITHOUT a radius only bias the ranking; with a radius TomTom would cut everything
  // outside the circle (a search for Sfax from Tunis would find nothing).
  if (near !== undefined) {
    url.searchParams.set('lat', String(near.latitude));
    url.searchParams.set('lon', String(near.longitude));
  }

  const body = await ask(url);
  const results = isRecord(body) ? body.results : undefined;
  if (!Array.isArray(results)) throw new TomTomUnavailable('TomTom answered something unexpected');
  return results.map(toHit).filter((hit): hit is TomTomHit => hit !== null);
}

// The nearest address of a point, or null when TomTom knows none. It can be far from the point (a road
// kilometres away, or a ferry line at sea): the caller checks the distance. Throws TomTomUnavailable.
export async function tomTomReverse(
  latitude: number,
  longitude: number,
  language: TomTomLanguage,
): Promise<TomTomHit | null> {
  const url = new URL(`${REVERSE_URL}${latitude},${longitude}.json`);
  url.searchParams.set('language', tomTomLanguage(language));

  const body = await ask(url);
  const addresses = isRecord(body) ? body.addresses : undefined;
  if (!Array.isArray(addresses))
    throw new TomTomUnavailable('TomTom answered something unexpected');
  return addresses.length === 0 ? null : toHit(addresses[0]);
}
