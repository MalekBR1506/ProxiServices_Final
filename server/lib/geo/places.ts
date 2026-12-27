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
  // Only for the place of a pin (placeAt): true when no street could be named, so the label is just
  // the area and the app asks the person to check the pin.
  approximate?: boolean;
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

const ARABIC_LETTER = /[\u0600-\u06FF]/;

// "Mégrine" and "Megrine" are the same word for a person: compared without accents and capitals.
function sameWord(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

// The parts of a label in ONE script: Photon translates only the name, so the street, the town and the
// governorate come in the local spelling (Arabic or French). For French and English the Arabic parts
// are left out; for Arabic the Latin parts are left out when there is an Arabic one. A part is never
// kept twice (also with another accent). The first part (the title) is always kept.
function inLanguage(parts: readonly string[], language: PlaceLanguage): string[] {
  const [title, ...others] = parts;
  const hasArabic = others.some((part) => ARABIC_LETTER.test(part));
  const kept = others.filter((part) =>
    language === 'ar' ? !hasArabic || ARABIC_LETTER.test(part) : !ARABIC_LETTER.test(part),
  );
  const seen = new Set<string>();
  return [title, ...kept].filter((part) => {
    const key = sameWord(part);
    if (part === '' || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// "La Marsa, Tunis", or in Arabic "المرسى، ولاية تونس" (with the Arabic comma).
function joinLabel(parts: readonly string[], language: PlaceLanguage): string {
  return parts.join(language === 'ar' ? '، ' : ', ');
}

function stateOf(properties: Properties): string {
  return text(properties.state).replace(/^(Gouvernorat|Governorate)\s+/i, '');
}

function labelOf(title: string, properties: Properties, language: PlaceLanguage): string {
  const parts = [
    title,
    text(properties.street),
    text(properties.district),
    text(properties.city),
    stateOf(properties),
  ];
  return joinLabel(inLanguage(parts, language), language);
}

// One feature of the answer, or null when it is not a usable place in Tunisia.
function toPlace(feature: unknown, language: PlaceLanguage): PlaceResult | null {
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
    label: labelOf(name, props, language),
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

  const places = features
    .map((feature) => toPlace(feature, language))
    .filter((place): place is PlaceResult => place !== null);
  return withoutDuplicates(places).slice(0, MAX_RESULTS);
}

// A pin farther than this from the nearest street or house is not "on" that street.
const STREET_RADIUS_M = 150;

// Metres between two points (haversine): enough to compare with STREET_RADIUS_M.
function metresBetween(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(bLat - aLat) / 2) ** 2 +
    Math.cos(rad(aLat)) * Math.cos(rad(bLat)) * Math.sin(rad(bLng - aLng) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

async function reverse(
  latitude: number,
  longitude: number,
  layers: readonly string[],
  language: PlaceLanguage,
): Promise<unknown[]> {
  const url = endpoint('reverse');
  url.searchParams.set('lat', String(latitude));
  url.searchParams.set('lon', String(longitude));
  url.searchParams.set('limit', '5');
  for (const layer of layers) url.searchParams.append('layer', layer);
  const lang = PHOTON_LANGUAGES[language];
  if (lang !== null) url.searchParams.set('lang', lang);

  const body = await ask(url);
  const features = (body as { features?: unknown } | null)?.features;
  if (!Array.isArray(features))
    throw new PlaceSearchError('Unexpected answer of the place service');
  return features;
}

// What the map picker shows for a pin placed by hand: the street first, then the town and the
// governorate, in the language asked ("Avenue Farhat Hached, Ben Arous"). The street is the nearest one
// within STREET_RADIUS_M and in the script of the language. When there is none, the area of the point
// ("Ezzahra, Ben Arous") with `approximate: true`: the app asks the person to check the pin. Null when
// the point is not in Tunisia or has no named area (the sea, the desert). Throws PlaceSearchError when
// the service can not answer.
export async function placeAt(
  latitude: number,
  longitude: number,
  language: PlaceLanguage = 'fr',
): Promise<PlaceResult | null> {
  for (const feature of await reverse(latitude, longitude, ['house', 'street'], language)) {
    const place = toPlace(feature, language);
    if (place === null) continue;
    if (metresBetween(latitude, longitude, place.latitude, place.longitude) > STREET_RADIUS_M) {
      continue;
    }
    const properties = (feature as { properties: Properties }).properties;
    const street =
      text(properties.type) === 'street'
        ? text(properties.name)
        : [text(properties.housenumber), text(properties.street)].filter(Boolean).join(' ');
    const parts = [street, text(properties.district), text(properties.city), stateOf(properties)];
    // A street written in another script than the language is not used: the area is.
    if (street === '' || ARABIC_LETTER.test(street) !== (language === 'ar')) continue;
    const label = inLanguage(parts, language);
    return { ...place, name: street, label: joinLabel(label, language), approximate: false };
  }

  for (const feature of await reverse(
    latitude,
    longitude,
    ['locality', 'district', 'city'],
    language,
  )) {
    const place = toPlace(feature, language);
    if (place === null) continue;
    const properties = (feature as { properties: Properties }).properties;
    const label = inLanguage([place.name, stateOf(properties)], language);
    return { ...place, label: joinLabel(label, language), approximate: true };
  }
  return null;
}
