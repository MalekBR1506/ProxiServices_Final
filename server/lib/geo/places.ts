// The place search of the map picker (docs/api-contract.md, "Search places"). THIS is the only file
// that knows the search service: its address, its parameters and the shape of its answer. The service
// today is Photon (https://photon.komoot.io, OpenStreetMap data, no key). To use another one (Google
// Places...), write another `searchPlaces` that returns the same `PlaceResult` list: nothing else changes.
//
// The public Photon server is free and shared (fair use). `PHOTON_URL` can point to our own copy later.

export type PlaceLanguage = 'fr' | 'en' | 'ar';

// One suggestion for the map picker. `name` is the short title, `label` the full line under it.
export type PlaceResult = {
  name: string;
  label: string;
  latitude: number;
  longitude: number;
  kind: string;
};

// The service did not answer in time, answered with an error, or answered something unexpected.
export class PlaceSearchError extends Error {}

const DEFAULT_URL = 'https://photon.komoot.io/api/';
// Photon wants west,south,east,north. A rectangle around Tunisia (the same limits as the position check
// of the server), then the answers are also filtered on the country, because the rectangle still
// contains a strip of Algeria and Libya.
const TUNISIA_BBOX = '7.5,30.2,11.65,37.6';
const COUNTRY = 'TN';
const ASK_FOR = 10;
export const MAX_RESULTS = 8;
const TIMEOUT_MS = 5000;

// Photon only translates the names into default, de, en and fr (`lang=ar` is refused with a 400). For
// Arabic no `lang` is sent: the names come in the local spelling, which is often Arabic in Tunisia.
const PHOTON_LANGUAGES: Record<PlaceLanguage, string | null> = { fr: 'fr', en: 'en', ar: null };

type Properties = Record<string, unknown>;
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

function titleOf(properties: Properties): string {
  const name = text(properties.name);
  if (name !== '') return name;
  // A house or a street without a name: "12 Rue de la Liberté".
  return [text(properties.housenumber), text(properties.street)]
    .filter((part) => part !== '')
    .join(' ');
}

function labelOf(title: string, properties: Properties): string {
  const state = text(properties.state).replace(/^(Gouvernorat|Governorate)\s+/i, '');
  const parts = [
    title,
    text(properties.street),
    text(properties.district),
    text(properties.city),
    state,
  ];
  const seen = new Set<string>();
  return parts
    .filter((part) => {
      const key = part.toLowerCase();
      if (part === '' || seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .join(', ');
}

// One feature of the answer, or null when it is not a usable place in Tunisia.
function toPlace(feature: unknown): PlaceResult | null {
  if (typeof feature !== 'object' || feature === null) return null;
  const { geometry, properties } = feature as { geometry?: unknown; properties?: unknown };
  if (typeof properties !== 'object' || properties === null) return null;
  const props = properties as Properties;
  if (text(props.countrycode).toUpperCase() !== COUNTRY) return null;

  const coordinates = (geometry as { coordinates?: unknown } | undefined)?.coordinates;
  if (!Array.isArray(coordinates)) return null;
  const [longitude, latitude] = coordinates as unknown[];
  if (typeof longitude !== 'number' || typeof latitude !== 'number') return null;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude)) return null;

  const name = titleOf(props);
  if (name === '') return null;
  return {
    name,
    label: labelOf(name, props),
    latitude,
    longitude,
    kind: text(props.type) || 'other',
  };
}

// Without twice the same place: same name at (about) the same spot, as the service often lists a town
// and its administrative boundary.
function withoutDuplicates(places: readonly PlaceResult[]): PlaceResult[] {
  const seen = new Set<string>();
  return places.filter((place) => {
    const key = `${place.name.toLowerCase()}|${place.latitude.toFixed(3)}|${place.longitude.toFixed(3)}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// Where Photon answers: `/api` for the search, `/reverse` for the place of a point.
function endpoint(path: 'search' | 'reverse'): URL {
  const base = process.env.PHOTON_URL || DEFAULT_URL;
  if (path === 'search') return new URL(base);
  // Photon serves the search at `/api` and the reverse lookup at `/reverse`, next to it.
  return new URL(`${base.replace(/\/api\/*$/, '').replace(/\/+$/, '')}/reverse`);
}

// The answer of Photon, or a PlaceSearchError. Only the name of the app is sent, nothing about the
// person who types.
async function ask(url: URL): Promise<unknown> {
  try {
    const response = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': 'ProxiService/1.0' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new PlaceSearchError(`The place service answered ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error instanceof PlaceSearchError) throw error;
    throw new PlaceSearchError('The place service could not be reached', { cause: error });
  }
}

// The places that match `query` in Tunisia, best first, at most MAX_RESULTS. Throws PlaceSearchError
// when the service can not answer: the caller decides what to tell the user.
export async function searchPlaces(
  query: string,
  language: PlaceLanguage = 'fr',
): Promise<PlaceResult[]> {
  const url = endpoint('search');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', String(ASK_FOR));
  url.searchParams.set('bbox', TUNISIA_BBOX);
  const lang = PHOTON_LANGUAGES[language];
  if (lang !== null) url.searchParams.set('lang', lang);

  const body = await ask(url);

  const features = (body as { features?: unknown } | null)?.features;
  if (!Array.isArray(features))
    throw new PlaceSearchError('Unexpected answer of the place service');

  const places = features.map(toPlace).filter((place): place is PlaceResult => place !== null);
  return withoutDuplicates(places).slice(0, MAX_RESULTS);
}

// What the map picker shows under a pin placed by hand: the area of the point, "Ezzahra, Ben Arous".
// Only areas are asked for (a locality, a district or a town), not the nearest street or house.
// Null when the point is not in Tunisia or has no named area (the sea, the desert). Throws
// PlaceSearchError when the service can not answer.
export async function placeAt(
  latitude: number,
  longitude: number,
  language: PlaceLanguage = 'fr',
): Promise<PlaceResult | null> {
  const url = endpoint('reverse');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('limit', '5');
  for (const layer of ['locality', 'district', 'city']) url.searchParams.append('layer', layer);
  const lang = PHOTON_LANGUAGES[language];
  if (lang !== null) url.searchParams.set('lang', lang);

  const body = await ask(url);
  const features = (body as { features?: unknown } | null)?.features;
  if (!Array.isArray(features))
    throw new PlaceSearchError('Unexpected answer of the place service');

  for (const feature of features) {
    const place = toPlace(feature);
    if (place === null) continue;
    // The label of a search lists the street and the town too; here the area and its governorate
    // are enough.
    const properties = (feature as { properties: Properties }).properties;
    return { ...place, label: labelOf(place.name, { state: properties.state }) };
  }
  return null;
}
