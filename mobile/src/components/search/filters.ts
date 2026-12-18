import type { ProviderListItem } from './types';

// The filters of the search screen and how they become a request to GET /api/providers
// (server/lib/search/params.ts). The API only knows: category (slug), delegation (exact name),
// q (100 characters at most), lat and lng (together), radius (km, needs lat and lng), sort
// (distance needs lat and lng) and page. Nothing else is sent.

export const SORT_KEYS = ['rating', 'price', 'distance'] as const;
export type SortKey = (typeof SORT_KEYS)[number];

export type SearchFilters = Readonly<{
  category: string | null;
  delegation: string | null;
  // Providers within this distance of the phone (needs the position).
  radiusKm: number | null;
  sort: SortKey | null;
  // Not an API parameter: the loaded results are filtered on the client (see applyMinRating).
  minRating: number | null;
}>;

export const EMPTY_FILTERS: SearchFilters = {
  category: null,
  delegation: null,
  radiusKm: null,
  sort: null,
  minRating: null,
};

export const MIN_RATING_CHIP = 4.8;
export const NEAR_CHIP_KM = 3;
export const RADIUS_OPTIONS = [1, 3, 5, 10, 25] as const;
// The API's maximum radius. Sorting by distance without a radius would otherwise use the server's
// default of 10 km, and hide the providers further away.
export const MAX_RADIUS_KM = 100;
export const MAX_QUERY_LENGTH = 100;
export const DEBOUNCE_MS = 350;

export type Point = Readonly<{ lat: number; lng: number }>;

export function normalizeQuery(text: string): string {
  return text.slice(0, MAX_QUERY_LENGTH).trim();
}

// "Note 4,8+" has no parameter: it sorts by rating (so the best providers come first) and the
// results below 4,8 are removed on the client.
export function effectiveSort(filters: SearchFilters): SortKey | null {
  return filters.sort ?? (filters.minRating === null ? null : 'rating');
}

// The filters that need the position of the phone: a radius, or the sort by distance.
export function needsPosition(filters: SearchFilters): boolean {
  return filters.radiusKm !== null || effectiveSort(filters) === 'distance';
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
  const withPoint = point !== null && needsPosition(filters);

  if (filters.category) params.push(['category', filters.category]);
  if (filters.delegation) params.push(['delegation', filters.delegation]);
  if (text !== '') params.push(['q', text]);
  if (withPoint) {
    params.push(['lat', point.lat.toFixed(5)], ['lng', point.lng.toFixed(5)]);
    params.push(['radius', String(filters.radiusKm ?? MAX_RADIUS_KM)]);
  }
  if (sort !== null && (sort !== 'distance' || withPoint)) params.push(['sort', sort]);
  if (page > 1) params.push(['page', String(page)]);

  const search = params.map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  return search === '' ? '/api/providers' : `/api/providers?${search}`;
}

// The results of "Note 4,8+": providers rated at least `min`. A provider without reviews has a rating
// of 0, so it is left out.
export function applyMinRating(
  items: readonly ProviderListItem[],
  min: number | null,
): readonly ProviderListItem[] {
  return min === null ? items : items.filter((item) => item.ratingAvg >= min);
}

// The three chips of the design that have a real meaning in the API. "Libre aujourd'hui" is not
// here on purpose: the API has no availability.
export type QuickChip = 'rating' | 'near' | 'price';

export function isQuickChipOn(filters: SearchFilters, chip: QuickChip): boolean {
  if (chip === 'rating') return filters.minRating !== null;
  if (chip === 'near') return filters.radiusKm === NEAR_CHIP_KM;
  return filters.sort === 'price';
}

export function toggleQuickChip(filters: SearchFilters, chip: QuickChip): SearchFilters {
  const on = isQuickChipOn(filters, chip);
  if (chip === 'rating') return { ...filters, minRating: on ? null : MIN_RATING_CHIP };
  if (chip === 'near') return { ...filters, radiusKm: on ? null : NEAR_CHIP_KM };
  return { ...filters, sort: on ? null : 'price' };
}

// The other applied filters, shown as selected chips next to the quick chips. The radius of 3 km and
// the sort by price are already the "Moins de 3 km" and "Prix" chips, so they are not repeated.
export type AppliedChip = 'category' | 'delegation' | 'radius' | 'sort';

export function appliedChips(filters: SearchFilters): AppliedChip[] {
  const chips: AppliedChip[] = [];
  if (filters.category) chips.push('category');
  if (filters.delegation) chips.push('delegation');
  if (filters.radiusKm !== null && filters.radiusKm !== NEAR_CHIP_KM) chips.push('radius');
  if (filters.sort === 'rating' || filters.sort === 'distance') chips.push('sort');
  return chips;
}

export function clearAppliedChip(filters: SearchFilters, chip: AppliedChip): SearchFilters {
  if (chip === 'category') return { ...filters, category: null };
  if (chip === 'delegation') return { ...filters, delegation: null };
  if (chip === 'radius') return { ...filters, radiusKm: null };
  return { ...filters, sort: null };
}
