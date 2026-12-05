import {
  EMPTY_FILTERS,
  activeFilterCount,
  appliedChips,
  applyMinRating,
  buildProvidersPath,
  clearAppliedChip,
  isQuickChipOn,
  needsPosition,
  normalizeQuery,
  toggleQuickChip,
  type SearchFilters,
} from '@/components/search/filters';
import type { ProviderListItem } from '@/components/search/types';

const point = { lat: 36.8, lng: 10.18 };
const base = { filters: EMPTY_FILTERS, query: '', point: null };

function provider(id: string, ratingAvg: number): ProviderListItem {
  return {
    id,
    name: id,
    bio: '',
    delegation: 'Tunis',
    latitude: null,
    longitude: null,
    ratingAvg,
    ratingCount: 1,
    categories: [],
    services: [],
  };
}

describe('buildProvidersPath', () => {
  it('sends nothing when nothing is chosen', () => {
    expect(buildProvidersPath(base)).toBe('/api/providers');
  });

  it('sends the category, delegation and query, encoded', () => {
    const filters: SearchFilters = {
      ...EMPTY_FILTERS,
      category: 'ac-repair',
      delegation: 'La Marsa',
    };
    expect(buildProvidersPath({ ...base, filters, query: ' fuite & eau ' })).toBe(
      '/api/providers?category=ac-repair&delegation=La%20Marsa&q=fuite%20%26%20eau',
    );
  });

  it('cuts the query at 100 characters', () => {
    const path = buildProvidersPath({ ...base, query: 'a'.repeat(150) });
    expect(path).toBe(`/api/providers?q=${'a'.repeat(100)}`);
  });

  it('sends the position with the radius', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, radiusKm: 3 };
    expect(buildProvidersPath({ ...base, filters, point })).toBe(
      '/api/providers?lat=36.80000&lng=10.18000&radius=3',
    );
  });

  it('leaves the radius out without a position', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, radiusKm: 3 };
    expect(buildProvidersPath({ ...base, filters })).toBe('/api/providers');
  });

  it('sorts by distance only with a position, and then with the largest radius', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, sort: 'distance' };
    expect(buildProvidersPath({ ...base, filters })).toBe('/api/providers');
    expect(buildProvidersPath({ ...base, filters, point })).toBe(
      '/api/providers?lat=36.80000&lng=10.18000&radius=100&sort=distance',
    );
  });

  it('does not send the position for a price sort', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, sort: 'price' };
    expect(buildProvidersPath({ ...base, filters, point })).toBe('/api/providers?sort=price');
  });

  it('sorts by rating for the rating chip, and sends the page after the first', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, minRating: 4.8 };
    expect(buildProvidersPath({ ...base, filters, page: 2 })).toBe(
      '/api/providers?sort=rating&page=2',
    );
  });
});

describe('quick chips', () => {
  it('turns each one on and off', () => {
    for (const chip of ['rating', 'near', 'price'] as const) {
      const on = toggleQuickChip(EMPTY_FILTERS, chip);
      expect(isQuickChipOn(on, chip)).toBe(true);
      expect(toggleQuickChip(on, chip)).toEqual(EMPTY_FILTERS);
    }
  });

  it('"near" is a 3 km radius and needs the position', () => {
    const near = toggleQuickChip(EMPTY_FILTERS, 'near');
    expect(near.radiusKm).toBe(3);
    expect(needsPosition(near)).toBe(true);
    expect(needsPosition(toggleQuickChip(EMPTY_FILTERS, 'price'))).toBe(false);
  });
});

describe('applied chips', () => {
  it('lists the filters the quick chips do not show, and clears them', () => {
    const filters: SearchFilters = {
      category: 'plumbing',
      delegation: 'Tunis',
      radiusKm: 5,
      sort: 'rating',
      minRating: null,
    };
    expect(appliedChips(filters)).toEqual(['category', 'delegation', 'radius', 'sort']);
    expect(appliedChips({ ...EMPTY_FILTERS, radiusKm: 3, sort: 'price' })).toEqual([]);
    expect(clearAppliedChip(filters, 'radius').radiusKm).toBeNull();
    expect(activeFilterCount(filters)).toBe(4);
  });
});

describe('applyMinRating and normalizeQuery', () => {
  it('keeps the providers rated at least the minimum', () => {
    const items = [provider('a', 4.9), provider('b', 4.7), provider('c', 0)];
    expect(applyMinRating(items, 4.8).map((item) => item.id)).toEqual(['a']);
    expect(applyMinRating(items, null)).toBe(items);
  });

  it('trims the query', () => {
    expect(normalizeQuery('  plombier ')).toBe('plombier');
  });
});
