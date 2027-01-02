// The place search of the map picker (docs/api-contract.md, "Search places"). THIS is the only file
// that knows the search service: its address, its parameters and the shape of its answer. The service
// today is Photon (https://photon.komoot.io, OpenStreetMap data, no key). To use another one (Google
// Places...), write another `searchPlaces` that returns the same `PlaceResult` list: nothing else changes.
//
// The public Photon server is free and shared (fair use). `PHOTON_URL` can point to our own copy later.
//
// TomTom comes first (`tomtom.ts`, key `TOMTOM_API_KEY`): better suggestions and street names, and fast.
// Photon is the fallback when TomTom is not set, fails, is too slow (3 s) or is over its limit.

import {
  isTomTomEnabled,
  tomTomReverse,
  tomTomSearch,
  TomTomUnavailable,
  type TomTomHit,
} from './tomtom';

export type PlaceLanguage = 'fr' | 'en' | 'ar';

// Which service gave a place: the app shows its credit ("© TomTom", "© OpenStreetMap contributors").
export type PlaceSource = 'tomtom' | 'photon';

// One suggestion for the map picker. `name` is the short title, `label` the full line under it.
export type PlaceResult = {
  name: string;
  label: string;
  latitude: number;
  longitude: number;
  kind: string;
  source: PlaceSource;
  // Only for the place of a pin (placeAt): true when no street could be named, so the label is just
  // the area and the app asks the person to check the pin.
  approximate?: boolean;
};

// The service did not answer in time, answered with an error, or answered something unexpected.
export class PlaceSearchError extends Error {}

// Where the person is looking (the pin or the GPS point of the map picker).
export type NearPoint = Readonly<{ latitude: number; longitude: number }>;

// The point rounded to 2 decimals (about 1 km): this is all the services and the cache get of it.
export function roundNear(latitude: number, longitude: number): NearPoint {
  return {
    latitude: Math.round(latitude * 100) / 100,
    longitude: Math.round(longitude * 100) / 100,
  };
}

const DEFAULT_URL = 'https://photon.komoot.io/api/';
// Photon wants west,south,east,north. A rectangle around Tunisia (the same limits as the position check
// of the server), then the answers are also filtered on the country, because the rectangle still
// contains a strip of Algeria and Libya.
const TUNISIA_BBOX = '7.5,30.2,11.65,37.6';
const COUNTRY = 'TN';
const ASK_FOR = 10;
export const MAX_RESULTS = 8;
// A service that does not answer in 3 seconds is given up (TomTom: the same, in tomtom.ts), so the worst
// wait for a name is one slow service, then one more, never several in a row.
export const PHOTON_TIMEOUT_MS = 3000;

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
    source: 'photon',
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
      signal: AbortSignal.timeout(PHOTON_TIMEOUT_MS),
    });
    if (!response.ok) throw new PlaceSearchError(`The place service answered ${response.status}`);
    return await response.json();
  } catch (error) {
    if (error instanceof PlaceSearchError) throw error;
    throw new PlaceSearchError('The place service could not be reached', { cause: error });
  }
}

async function searchPhoton(
  query: string,
  language: PlaceLanguage,
  near?: NearPoint,
): Promise<PlaceResult[]> {
  const url = endpoint('search');
  url.searchParams.set('q', query);
  url.searchParams.set('limit', String(ASK_FOR));
  url.searchParams.set('bbox', TUNISIA_BBOX);
  const lang = PHOTON_LANGUAGES[language];
  if (lang !== null) url.searchParams.set('lang', lang);
  // Where the person is looking: Photon prefers the places near this point.
  if (near !== undefined) {
    url.searchParams.set('lat', String(near.latitude));
    url.searchParams.set('lon', String(near.longitude));
  }

  const body = await ask(url);

  const features = (body as { features?: unknown } | null)?.features;
  if (!Array.isArray(features))
    throw new PlaceSearchError('Unexpected answer of the place service');

  const places = features
    .map((feature) => toPlace(feature, language))
    .filter((place): place is PlaceResult => place !== null);
  return nearestFirst(withoutDuplicates(places), near);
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

// True when TomTom is set but the answer comes from Photon only: TomTom failed or was too slow, so the
// answer is a fallback that must not be kept. An empty answer is a real answer.
export function isPhotonFallback(results: readonly PlaceResult[]): boolean {
  return (
    isTomTomEnabled() && results.length > 0 && results.every((place) => place.source === 'photon')
  );
}

// What the map picker shows for a pin placed by hand: the street first, then the town and the
// governorate, in the language asked ("Avenue Farhat Hached, Ben Arous"). The street is the nearest one
// within STREET_RADIUS_M and in the script of the language. When there is none, the area of the point
// ("Ezzahra, Ben Arous") with `approximate: true`: the app asks the person to check the pin. Null when
// the point is not in Tunisia or has no named area (the sea, the desert). Throws PlaceSearchError when
// the service can not answer.
async function placeAtPhoton(
  latitude: number,
  longitude: number,
  language: PlaceLanguage,
): Promise<PlaceResult | null> {
  // The street and the area are asked together: when there is no street the area is already there,
  // instead of a second wait after the first one.
  const streetsAsked = reverse(latitude, longitude, ['house', 'street'], language);
  const areasAsked = reverse(latitude, longitude, ['locality', 'district', 'city'], language);
  // If the street answer fails or is enough, nobody waits for the area: its error is not "unhandled".
  areasAsked.catch(() => undefined);

  for (const feature of await streetsAsked) {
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

  for (const feature of await areasAsked) {
    const place = toPlace(feature, language);
    if (place === null) continue;
    // An area named only in another script than the language is not used: nothing is better than a
    // name the person cannot read (an Arabic area under an English screen).
    if (ARABIC_LETTER.test(place.name) !== (language === 'ar')) continue;
    const properties = (feature as { properties: Properties }).properties;
    const label = inLanguage([place.name, stateOf(properties)], language);
    return { ...place, label: joinLabel(label, language), approximate: true };
  }
  return null;
}

// ---- TomTom first, Photon as the fallback ----

// The rectangle of TUNISIA_BBOX as numbers, for the check of a point.
const [BOX_WEST, BOX_SOUTH, BOX_EAST, BOX_NORTH] = TUNISIA_BBOX.split(',').map(Number);
const inTunisiaBox = (latitude: number, longitude: number): boolean =>
  longitude >= BOX_WEST && longitude <= BOX_EAST && latitude >= BOX_SOUTH && latitude <= BOX_NORTH;

// A street of TomTom is a few hundred metres long. A ferry line ("Tunis - Marseille") or a long road is
// much bigger: such an answer is not used to name a pin.
const STREET_MAX_BOX_M = 5000;

// A hit of TomTom -> a place of ours, or null when it is not in Tunisia or has no name. The label has
// ONE script and no repeated part, like the Photon ones.
function placeOfHit(hit: TomTomHit, language: PlaceLanguage): PlaceResult | null {
  if (hit.countryCode !== COUNTRY || !inTunisiaBox(hit.latitude, hit.longitude)) return null;
  const parts = [hit.title, hit.street, hit.district, hit.town, hit.state];
  return {
    name: hit.title,
    label: joinLabel(inLanguage(parts, language), language),
    latitude: hit.latitude,
    longitude: hit.longitude,
    kind: hit.kind,
    source: 'tomtom',
  };
}

// Towns, districts and the like: what people mean by "Ennasr" or "Lac 2" before any street of that name.
const AREA_KINDS = new Set(['geography', 'locality', 'district', 'city', 'county', 'state']);
const isArea = (place: PlaceResult): boolean => AREA_KINDS.has(place.kind);

// With a position (`near`): the towns and districts first, then the streets and the rest, each group with
// the nearest first (Tunis before Béja or Kebili). Without a position the order of the service is kept.
// At most MAX_RESULTS places.
function nearestFirst(places: readonly PlaceResult[], near?: NearPoint): PlaceResult[] {
  if (near === undefined) return places.slice(0, MAX_RESULTS);
  const distance = (place: PlaceResult) =>
    metresBetween(near.latitude, near.longitude, place.latitude, place.longitude);
  // Array.sort is stable: two places at the same distance keep the order of the service.
  return [...places]
    .sort((x, y) => Number(isArea(y)) - Number(isArea(x)) || distance(x) - distance(y))
    .slice(0, MAX_RESULTS);
}

// The places that match `query` in Tunisia, best first, at most MAX_RESULTS. TomTom answers first;
// Photon answers when TomTom is not set, fails, is too slow, is over its limit or finds nothing. Throws
// PlaceSearchError when no service can answer: the caller decides what to tell the user.
export async function searchPlaces(
  query: string,
  language: PlaceLanguage = 'fr',
  near?: NearPoint,
): Promise<PlaceResult[]> {
  if (isTomTomEnabled()) {
    try {
      const places = (await tomTomSearch(query, language, near))
        .map((hit) => placeOfHit(hit, language))
        .filter((place): place is PlaceResult => place !== null);
      const found = nearestFirst(withoutDuplicates(places), near);
      if (found.length > 0) return found;
    } catch (error) {
      if (!(error instanceof TomTomUnavailable)) throw error;
    }
  }
  return searchPhoton(query, language, near);
}

// What the map picker shows for a pin placed by hand: the street first, then the town and the
// governorate, in the language asked ("Avenue Farhat Hached, Ben Arous"). TomTom names the street when
// it is within STREET_RADIUS_M of the pin, is one street (not a ferry line or a long road), is in
// Tunisia and is written in the script of the language. In every other case Photon answers: the area of
// the point with `approximate: true`, or null for the sea and what is outside Tunisia. So a pin in the
// sea is refused, even when TomTom knows a ferry line or a road kilometres away. Photon also answers
// when TomTom is not set, fails, is too slow or is over its limit. Throws PlaceSearchError when the
// service that has to answer can not.
export async function placeAt(
  latitude: number,
  longitude: number,
  language: PlaceLanguage = 'fr',
): Promise<PlaceResult | null> {
  if (isTomTomEnabled()) {
    try {
      const hit = await tomTomReverse(latitude, longitude, language);
      const place = hit === null ? null : placeOfHit(hit, language);
      if (hit !== null && place !== null) {
        const near =
          metresBetween(latitude, longitude, hit.latitude, hit.longitude) <= STREET_RADIUS_M;
        const rightScript =
          hit.street !== '' && ARABIC_LETTER.test(hit.street) === (language === 'ar');
        if (near && rightScript && hit.boxMetres <= STREET_MAX_BOX_M) {
          const label = joinLabel(
            inLanguage([hit.street, hit.district, hit.town, hit.state], language),
            language,
          );
          return { ...place, name: hit.street, label, approximate: false };
        }
      }
    } catch (error) {
      if (!(error instanceof TomTomUnavailable)) throw error;
    }
  }
  return placeAtPhoton(latitude, longitude, language);
}
