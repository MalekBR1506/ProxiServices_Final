// The filters of the search screen and how they become a request to GET /api/providers
// (server/lib/search/params.ts). The API knows: category (slug), q (100 characters at most), lat and
// lng (together, in Tunisia), radius (km, needs lat and lng), sort (distance needs lat and lng),
// minRating, priceMin and priceMax (R26) and page. The place is a position (R26): the phone ("Ma position") or a pin on the map, never a
// delegation name any more.

// The four orders of R26, in the order of the sort row: "Meilleur choix" (the smart ranking of the
// server, sort=best), "Le plus proche", "Mieux notés", "Moins cher".
export const SORT_KEYS = ['best', 'distance', 'rating', 'price'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export type Point = Readonly<{ lat: number; lng: number }>;

// Where the client searches: around the phone, or around a pin put on the map.
export type SearchLocation = Readonly<{ kind: 'me' }> | Readonly<{ kind: 'pin'; point: Point }>;

export type SearchFilters = Readonly<{
  category: string | null;
  location: SearchLocation | null;
  // Providers within this distance of the place (the phone or the pin).
  radiusKm: number | null;
  sort: SortKey | null;
  // The lowest average rating (the rating slider, or the "Note 4,8+" chip).
  minRating: number | null;
  // The range of the "from" price, in DT (the price slider).
  price: PriceRange | null;
}>;

export type PriceRange = Readonly<{ min: number; max: number }>;

export const EMPTY_FILTERS: SearchFilters = {
  category: null,
  location: null,
  radiusKm: null,
  sort: null,
  minRating: null,
  price: null,
};

export const MIN_RATING_CHIP = 4.8;
export const NEAR_CHIP_KM = 3;
// The three sliders of the filters (R26). At the ends of the price slider there is no limit: 0 DT
// sends no priceMin, and 500 DT means "500 DT and more" (no priceMax).
export const RATING_SLIDER = { min: 1, max: 5, step: 0.5 } as const;
export const DISTANCE_SLIDER = { min: 1, max: 50, step: 1 } as const;
export const PRICE_SLIDER = { min: 0, max: 500, step: 10 } as const;
// The API's maximum radius. Sorting by distance without a radius would otherwise use the server's
// default of 10 km, and hide the providers further away.
export const MAX_RADIUS_KM = 100;
// The distance around a chosen place when the client did not choose one.
export const DEFAULT_DISTANCE_KM = 10;
export const MAX_QUERY_LENGTH = 100;
export const DEBOUNCE_MS = 350;

// Is a point in Tunisia? The same rectangle as the server (server/lib/geo/tunisia.ts, approximate:
// there is no border data), so a pin abroad is refused before it is sent. The server refuses it too
// (400 OUTSIDE_TUNISIA). __tests__/search-filters.test.ts checks that the numbers are the server's.
export const TUNISIA_BOUNDS = {
  minLatitude: 30.2,
  maxLatitude: 37.6,
  minLongitude: 7.5,
  maxLongitude: 11.65,
} as const;

export function isInTunisia(point: Point): boolean {
  return (
    Number.isFinite(point.lat) &&
    Number.isFinite(point.lng) &&
    point.lat >= TUNISIA_BOUNDS.minLatitude &&
    point.lat <= TUNISIA_BOUNDS.maxLatitude &&
    point.lng >= TUNISIA_BOUNDS.minLongitude &&
    point.lng <= TUNISIA_BOUNDS.maxLongitude
  );
}

export function normalizeQuery(text: string): string {
  return text.slice(0, MAX_QUERY_LENGTH).trim();
}

// The sort sent to the server. The rating and the price are filters of their own now (R26): they do
// not change the order any more.
export function effectiveSort(filters: SearchFilters): SortKey | null {
  return filters.sort;
}

// The price range as sent: an end at the edge of the slider is no limit.
export function priceParams(price: PriceRange | null): { min: number | null; max: number | null } {
  if (price === null) return { min: null, max: null };
  return {
    min: price.min > PRICE_SLIDER.min ? price.min : null,
    max: price.max < PRICE_SLIDER.max ? price.max : null,
  };
}

// The filters that need the position of the phone: "Ma position", or (without a pin) a radius or the
// sort by distance.
export function needsPosition(filters: SearchFilters): boolean {
  if (filters.location !== null) return filters.location.kind === 'me';
  return filters.radiusKm !== null || effectiveSort(filters) === 'distance';
}

// The point the search is made around: the pin, or the phone when a filter needs it. A point outside
// Tunisia is never sent (the search answers without it, and the screen says why).
export function searchPoint(filters: SearchFilters, phone: Point | null): Point | null {
  const point = filters.location?.kind === 'pin' ? filters.location.point : phone;
  if (point === null || (filters.location?.kind !== 'pin' && !needsPosition(filters))) return null;
  return isInTunisia(point) ? point : null;
}

// The phone is abroad (or the pin is): the search can not use it.
export function pointIsOutside(filters: SearchFilters, phone: Point | null): boolean {
  const point = filters.location?.kind === 'pin' ? filters.location.point : phone;
  if (point === null || (filters.location?.kind !== 'pin' && !needsPosition(filters))) return false;
  return !isInTunisia(point);
}

export function activeFilterCount(filters: SearchFilters): number {
  return Object.values(filters).filter((value) => value !== null).length;
}

export function hasActiveFilters(filters: SearchFilters): boolean {
  return activeFilterCount(filters) > 0;
}

// The path of the request. When a filter needs the position and there is none (refused, or not
// found yet), the radius and the sort by distance are left out, so the search still answers.
export function buildProvidersPath({
  filters,
  query,
  point,
  page = 1,
}: Readonly<{
  filters: SearchFilters;
  query: string;
  point: Point | null;
  page?: number;
}>): string {
  const params: [string, string][] = [];
  const text = normalizeQuery(query);
  const sort = effectiveSort(filters);
  const around = searchPoint(filters, point);
  const withPoint = around !== null;
  // A chosen place without a distance uses 10 km; the sort by distance alone uses the largest radius.
  const radius =
    filters.radiusKm ?? (filters.location !== null ? DEFAULT_DISTANCE_KM : MAX_RADIUS_KM);

  if (filters.category) params.push(['category', filters.category]);
  if (text !== '') params.push(['q', text]);
  if (around !== null) {
    params.push(['lat', around.lat.toFixed(5)], ['lng', around.lng.toFixed(5)]);
    params.push(['radius', String(radius)]);
  }
  if (sort !== null && (sort !== 'distance' || withPoint)) params.push(['sort', sort]);
  if (filters.minRating !== null) params.push(['minRating', String(filters.minRating)]);
  const prices = priceParams(filters.price);
  if (prices.min !== null) params.push(['priceMin', String(prices.min)]);
  if (prices.max !== null) params.push(['priceMax', String(prices.max)]);
  if (page > 1) params.push(['page', String(page)]);

  const search = params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  return search === '' ? '/api/providers' : `/api/providers?${search}`;
}

// The two quick chips of the design that have a real meaning in the API. "Libre aujourd'hui" is not
// here on purpose: the search does not read the availability. The sort by price is "Moins cher" in
// the sort row (R26).
export type QuickChip = 'rating' | 'near';

export function isQuickChipOn(filters: SearchFilters, chip: QuickChip): boolean {
  if (chip === 'rating') return filters.minRating === MIN_RATING_CHIP;
  return filters.radiusKm === NEAR_CHIP_KM;
}

export function toggleQuickChip(filters: SearchFilters, chip: QuickChip): SearchFilters {
  const on = isQuickChipOn(filters, chip);
  if (chip === 'rating') return { ...filters, minRating: on ? null : MIN_RATING_CHIP };
  return { ...filters, radiusKm: on ? null : NEAR_CHIP_KM };
}

// A tap on the sort row: that order, or back to the order of the server when it is tapped again.
export function pickSort(filters: SearchFilters, sort: SortKey): SearchFilters {
  return { ...filters, sort: filters.sort === sort ? null : sort };
}

// The other active filters, shown as removable chips after the quick chips. The 3 km radius and the
// 4,8 rating are already the quick chips, and the sort is in the sort row, so they are not repeated.
export type AppliedChip = 'category' | 'location' | 'radius' | 'rating' | 'price';

export function appliedChips(filters: SearchFilters): AppliedChip[] {
  const chips: AppliedChip[] = [];
  if (filters.category) chips.push('category');
  if (filters.location) chips.push('location');
  if (filters.radiusKm !== null && filters.radiusKm !== NEAR_CHIP_KM) chips.push('radius');
  if (filters.minRating !== null && filters.minRating !== MIN_RATING_CHIP) chips.push('rating');
  const prices = priceParams(filters.price);
  if (prices.min !== null || prices.max !== null) chips.push('price');
  return chips;
}

export function clearAppliedChip(filters: SearchFilters, chip: AppliedChip): SearchFilters {
  if (chip === 'category') return { ...filters, category: null };
  if (chip === 'location') return { ...filters, location: null };
  if (chip === 'radius') return { ...filters, radiusKm: null };
  if (chip === 'rating') return { ...filters, minRating: null };
  return { ...filters, price: null };
}
