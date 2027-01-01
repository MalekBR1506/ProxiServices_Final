import { hasActiveFilters, RADIUS_OPTIONS, type SearchFilters } from './filters';

// The two actions of an empty result ("Aucun artisan trouvé"): "Élargir la zone" and "Réinitialiser les
// filtres". No React here, so they are tested in __tests__/search-empty-actions.test.ts.

// The next bigger radius of the filter sheet, or null (no limit) when there is none: from 3 km to 5 km,
// and from 25 km to no limit. A radius that is not an option goes to the next bigger option.
export function nextRadius(radiusKm: number): number | null {
  return RADIUS_OPTIONS.find((option) => option > radiusKm) ?? null;
}

// The same filters with a wider zone. Without a radius there is no zone to widen: no change.
export function widenArea(filters: SearchFilters): SearchFilters {
  if (filters.radiusKm === null) return filters;
  return { ...filters, radiusKm: nextRadius(filters.radiusKm) };
}

// "Élargir la zone" shows only with a radius; "Réinitialiser les filtres" with any filter on.
export function emptyActions(filters: SearchFilters): { widen: boolean; clear: boolean } {
  return { widen: filters.radiusKm !== null, clear: hasActiveFilters(filters) };
}
