import { formatCoordinates, roundCoordinates, type Coordinates } from '../provider/location';

// The logic of the MapPicker without React, so it is tested in __tests__/map-picker.test.ts:
// the search request, the answer of GET /api/geo/search, the radius and the circle on the map.

// 3 km at least: a craftsman does not work in a 1 km circle.
export const RADIUS_MIN_KM = 3;
export const RADIUS_MAX_KM = 50;
export const RADIUS_DEFAULT_KM = 10;

// The same limits as the server (lib/validation/geo.ts): q has 2 to 100 characters.
export const QUERY_MIN = 2;
export const QUERY_MAX = 100;

// The service that gave a place (docs/api-contract.md "Places"): its credit is shown under the map.
export type PlaceSource = 'tomtom' | 'photon';

// One suggestion of GET /api/geo/search (docs/api-contract.md "Places").
export type PlaceResult = Readonly<{
  name: string;
  label: string;
  latitude: number;
  longitude: number;
  kind: string;
  source?: PlaceSource;
  // Only for the place of a pin: no street could be named, the label is just the area.
  approximate?: boolean;
}>;

// The place the user picked: its coordinates and its name ("La Marsa, Tunis"), from a suggestion or
// from GET /api/geo/place. A pin that was just placed by hand has no label yet; `none` is set when the
// service found no place under it (the sea, outside Tunisia); `approximate` when only the area is named.
// `coarse` is set for a district or a town chosen from the suggestions: its point is the middle of an
// area, not a building, so the pin must be placed by hand before it can be used as an address.
export type PickedPlace = Coordinates &
  Readonly<{
    label: string | null;
    approximate?: boolean;
    none?: boolean;
    coarse?: boolean;
    source?: PlaceSource;
  }>;

// What a suggestion is when it names an area and not a building or a street.
const COARSE_KINDS: readonly string[] = [
  'locality',
  'district',
  'suburb',
  'neighbourhood',
  'quarter',
  'city',
  'town',
  'village',
  'municipality',
  'county',
  'state',
  'region',
  'country',
  // TomTom: every "Geography" answer is an area (its entity types are listed too, in case they are sent).
  'geography',
  'countrysubdivision',
  'countrysecondarysubdivision',
  'countrytertiarysubdivision',
  'municipalitysubdivision',
  'postalcodearea',
];

export function isCoarseKind(kind: string): boolean {
  return COARSE_KINDS.includes(kind.trim().toLowerCase());
}

// Can this place be used as an address? Only a place with a real name that is not a whole area: not a
// pin in the sea, not "Les Berges du Lac 2" as such, and not a pin that only got the name of the area
// around it (`approximate`: a pin in a lake is named the same way). The person moves the pin first.
export function isUsablePlace(place: PickedPlace | null): place is PickedPlace & { label: string } {
  return (
    place !== null &&
    place.label !== null &&
    place.none !== true &&
    place.coarse !== true &&
    place.approximate !== true
  );
}

// A district or a town was chosen: the picker asks for the pin on the building.
export function needsPinOnBuilding(place: PickedPlace | null): boolean {
  return place !== null && place.coarse === true && place.none !== true;
}

// "Avenue Farhat Hached, Mégrine" -> the street on the first line, the town below. A label with no
// comma is only the first line.
export function placeLines(label: string): { first: string; second: string } {
  const cut = label.indexOf(',');
  if (cut === -1) return { first: label.trim(), second: '' };
  return { first: label.slice(0, cut).trim(), second: label.slice(cut + 1).trim() };
}

// How close the map zooms on a district or a town, so the building can be found.
export const COARSE_ZOOM_DELTA = 0.004;

export function isQueryReady(query: string): boolean {
  const length = query.trim().length;
  return length >= QUERY_MIN && length <= QUERY_MAX;
}

// `near` is where the person is looking (the pin or the GPS point): the nearest places come first. It is
// rounded to 2 decimals (about 1 km), like the server does, so the same square asks the same question.
export function searchPath(
  query: string,
  language: string,
  near?: Coordinates | null,
): string | null {
  if (!isQueryReady(query)) return null;
  const words = `q=${encodeURIComponent(query.trim())}&language=${encodeURIComponent(language)}`;
  if (near === undefined || near === null) return `/api/geo/search?${words}`;
  return `/api/geo/search?${words}&lat=${near.latitude.toFixed(2)}&lng=${near.longitude.toFixed(2)}`;
}

// GET /api/geo/place: the name of the area of a pin placed by hand. The point is rounded like the
// server's cache (about 110 m), so a pin moved a little asks the same thing.
export function placePath(point: Coordinates, language: string): string {
  const lat = point.latitude.toFixed(3);
  const lng = point.longitude.toFixed(3);
  return `/api/geo/place?lat=${lat}&lng=${lng}&language=${encodeURIComponent(language)}`;
}

function isPlaceResult(value: unknown): value is PlaceResult {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.name === 'string' &&
    typeof item.label === 'string' &&
    typeof item.kind === 'string' &&
    typeof item.latitude === 'number' &&
    typeof item.longitude === 'number' &&
    Number.isFinite(item.latitude) &&
    Number.isFinite(item.longitude)
  );
}

// The suggestions of the answer { results: [...] }; anything that is not a place is dropped.
export function parsePlaces(data: unknown): PlaceResult[] {
  if (typeof data !== 'object' || data === null) return [];
  const results = (data as { results?: unknown }).results;
  return Array.isArray(results) ? results.filter(isPlaceResult) : [];
}

// The answer { place: {...} | null } of GET /api/geo/place; null when there is no usable place.
export function parseDetectedPlace(data: unknown): PlaceResult | null {
  if (typeof data !== 'object' || data === null) return null;
  const place = (data as { place?: unknown }).place;
  return isPlaceResult(place) ? place : null;
}

// The source of a place when the server said one we know; the credit shows nothing otherwise.
function sourceOf(place: Readonly<{ source?: unknown }>): { source?: PlaceSource } {
  return place.source === 'tomtom' || place.source === 'photon' ? { source: place.source } : {};
}

// The key of the credit line for a source: TomTom, or OpenStreetMap for Photon. No source, no line.
export function creditKey(source: PlaceSource | null | undefined): string | null {
  if (source === 'tomtom') return 'mapPicker.creditTomtom';
  if (source === 'photon') return 'mapPicker.credit';
  return null;
}

export function pickedFromResult(result: PlaceResult): PickedPlace {
  const place = { ...roundCoordinates(result), label: result.label, ...sourceOf(result) };
  return isCoarseKind(result.kind) ? { ...place, coarse: true } : place;
}

// The pin that was placed by hand, now with the name the server found under it.
export function namedPin(pin: Coordinates, found: PlaceResult): PickedPlace {
  return {
    ...roundCoordinates(pin),
    label: found.label,
    approximate: found.approximate === true,
    ...sourceOf(found),
  };
}

// The pin that was placed by hand, where no place was found.
export function emptyPin(pin: Coordinates): PickedPlace {
  return { ...roundCoordinates(pin), label: null, none: true };
}

export function pickedFromPoint(point: Coordinates): PickedPlace {
  return { ...roundCoordinates(point), label: null };
}

// "La Marsa, Tunis", or the coordinates of a pin placed by hand.
export function placeText(place: PickedPlace): string {
  return place.label ?? formatCoordinates(place);
}

export function clampRadius(value: number): number {
  if (!Number.isFinite(value)) return RADIUS_DEFAULT_KM;
  return Math.min(RADIUS_MAX_KM, Math.max(RADIUS_MIN_KM, Math.round(value)));
}

// The slider position (0 at the start edge, 1 at the end edge) <-> a radius in km. `rtl` flips the
// side, because the start edge is on the right in Arabic.
export function radiusFromFraction(fraction: number, rtl: boolean): number {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0));
  const along = rtl ? 1 - clamped : clamped;
  return clampRadius(RADIUS_MIN_KM + along * (RADIUS_MAX_KM - RADIUS_MIN_KM));
}

// The position of the thumb along the track, from 0 (start edge) to 1 (end edge).
export function fractionFromRadius(radius: number): number {
  return (clampRadius(radius) - RADIUS_MIN_KM) / (RADIUS_MAX_KM - RADIUS_MIN_KM);
}

export function radiusMeters(radiusKm: number): number {
  return clampRadius(radiusKm) * 1000;
}

// A map region that shows the whole circle of the radius around the centre (1 degree of latitude
// is about 111 km; the circle takes about 70 % of the map).
export function regionForRadius(centre: Coordinates, radiusKm: number) {
  const delta = (clampRadius(radiusKm) * 2 * 1.4) / 111;
  return {
    latitude: centre.latitude,
    longitude: centre.longitude,
    latitudeDelta: delta,
    longitudeDelta: delta,
  };
}

// "#RRGGBB" and an opacity from 0 to 1 -> "#RRGGBBAA", for the fill of the circle.
export function withAlpha(hex: string, opacity: number): string {
  const alpha = Math.round(Math.min(1, Math.max(0, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return /^#[0-9a-fA-F]{6}$/.test(hex) ? `${hex}${alpha}` : hex;
}

// The circle of the radius as a polygon of points (the map draws it the same way on every phone).
// 1 degree of latitude is about 111 km; a degree of longitude is shorter by the cosine of the latitude.
export function circlePoints(centre: Coordinates, radiusKm: number, steps = 72): Coordinates[] {
  const km = clampRadius(radiusKm);
  const latitudeDelta = km / 111;
  const longitudeDelta = km / (111 * Math.max(0.01, Math.cos((centre.latitude * Math.PI) / 180)));
  return Array.from({ length: steps }, (_, index) => {
    const angle = (index / steps) * 2 * Math.PI;
    return {
      latitude: centre.latitude + latitudeDelta * Math.sin(angle),
      longitude: centre.longitude + longitudeDelta * Math.cos(angle),
    };
  });
}
