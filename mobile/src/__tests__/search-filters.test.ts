import {
  EMPTY_FILTERS,
  activeFilterCount,
  appliedChips,
  buildProvidersPath,
  clearAppliedChip,
  isInTunisia,
  isQuickChipOn,
  needsPosition,
  normalizeQuery,
  pickSort,
  pointIsOutside,
  searchPoint,
  SORT_KEYS,
  toggleQuickChip,
  TUNISIA_BOUNDS,
  type SearchFilters,
} from '@/components/search/filters';

import { TUNISIA_BOUNDS as SERVER_BOUNDS } from '../../../server/lib/geo/tunisia';

const point = { lat: 36.8, lng: 10.18 };
const base = { filters: EMPTY_FILTERS, query: '', point: null };

describe('buildProvidersPath', () => {
  it('sends nothing when nothing is chosen', () => {
    expect(buildProvidersPath(base)).toBe('/api/providers');
  });

  it('sends the category and the query, encoded, and never a delegation', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, category: 'ac-repair' };
    expect(buildProvidersPath({ ...base, filters, query: ' fuite & eau ' })).toBe(
      '/api/providers?category=ac-repair&q=fuite%20%26%20eau',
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

  it('sends the rating chip as minRating, without changing the order, and the page after the first', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, minRating: 4.8 };
    expect(buildProvidersPath({ ...base, filters, page: 2 })).toBe(
      '/api/providers?minRating=4.8&page=2',
    );
  });
});

describe('quick chips', () => {
  it('turns each one on and off', () => {
    for (const chip of ['rating', 'near'] as const) {
      const on = toggleQuickChip(EMPTY_FILTERS, chip);
      expect(isQuickChipOn(on, chip)).toBe(true);
      expect(toggleQuickChip(on, chip)).toEqual(EMPTY_FILTERS);
    }
  });

  it('"near" is a 3 km radius and needs the position', () => {
    const near = toggleQuickChip(EMPTY_FILTERS, 'near');
    expect(near.radiusKm).toBe(3);
    expect(needsPosition(near)).toBe(true);
    expect(needsPosition(toggleQuickChip(EMPTY_FILTERS, 'rating'))).toBe(false);
  });
});

describe('applied chips', () => {
  it('lists the filters the quick chips and the sort row do not show, and clears them', () => {
    const filters: SearchFilters = {
      category: 'plumbing',
      location: { kind: 'me' },
      radiusKm: 5,
      sort: 'rating',
      minRating: 3.5,
      price: { min: 30, max: 120 },
    };
    expect(appliedChips(filters)).toEqual(['category', 'location', 'radius', 'rating', 'price']);
    expect(clearAppliedChip(filters, 'location').location).toBeNull();
    expect(clearAppliedChip(filters, 'radius').radiusKm).toBeNull();
    expect(clearAppliedChip(filters, 'rating').minRating).toBeNull();
    expect(clearAppliedChip(filters, 'price').price).toBeNull();
    expect(activeFilterCount(filters)).toBe(6);
  });

  it('does not repeat the quick chips, the sort, or a price range that is the whole slider', () => {
    const filters: SearchFilters = {
      ...EMPTY_FILTERS,
      radiusKm: 3,
      minRating: 4.8,
      sort: 'price',
      price: { min: 0, max: 500 },
    };
    expect(appliedChips(filters)).toEqual([]);
  });
});

describe('normalizeQuery', () => {
  it('trims the query', () => {
    expect(normalizeQuery('  plombier ')).toBe('plombier');
  });
});

describe('the place of the search (R26): the phone or a pin', () => {
  const pin = { lat: 36.8782, lng: 10.3247 };

  it('searches around the pin with 10 km when no distance is chosen, without asking the phone', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, location: { kind: 'pin', point: pin } };
    expect(needsPosition(filters)).toBe(false);
    expect(buildProvidersPath({ ...base, filters, point })).toBe(
      '/api/providers?lat=36.87820&lng=10.32470&radius=10',
    );
  });

  it('uses the distance that was chosen around the pin', () => {
    const filters: SearchFilters = {
      ...EMPTY_FILTERS,
      location: { kind: 'pin', point: pin },
      radiusKm: 25,
    };
    expect(buildProvidersPath({ ...base, filters })).toBe(
      '/api/providers?lat=36.87820&lng=10.32470&radius=25',
    );
  });

  it('"Ma position" needs the phone, and searches around it with 10 km', () => {
    const filters: SearchFilters = { ...EMPTY_FILTERS, location: { kind: 'me' } };
    expect(needsPosition(filters)).toBe(true);
    expect(buildProvidersPath({ ...base, filters, point })).toBe(
      '/api/providers?lat=36.80000&lng=10.18000&radius=10',
    );
    // No position yet: the search answers without it.
    expect(buildProvidersPath({ ...base, filters })).toBe('/api/providers');
  });

  it('never sends a point outside Tunisia, and says so', () => {
    const rome = { lat: 41.9, lng: 12.5 };
    const pinAbroad: SearchFilters = { ...EMPTY_FILTERS, location: { kind: 'pin', point: rome } };
    expect(searchPoint(pinAbroad, null)).toBeNull();
    expect(pointIsOutside(pinAbroad, null)).toBe(true);
    expect(buildProvidersPath({ ...base, filters: pinAbroad })).toBe('/api/providers');
    const me: SearchFilters = { ...EMPTY_FILTERS, location: { kind: 'me' } };
    expect(pointIsOutside(me, rome)).toBe(true);
    expect(pointIsOutside(me, point)).toBe(false);
    // Without a filter that needs it, the position of the phone is not used at all.
    expect(pointIsOutside(EMPTY_FILTERS, rome)).toBe(false);
  });

  it('checks Tunisia with the same rectangle as the server', () => {
    expect(TUNISIA_BOUNDS).toEqual(SERVER_BOUNDS);
    expect(isInTunisia({ lat: 36.8, lng: 10.18 })).toBe(true);
    expect(isInTunisia({ lat: 33.8, lng: 10.9 })).toBe(true); // Djerba
    expect(isInTunisia({ lat: 35.5, lng: 12.6 })).toBe(false); // Lampedusa
    expect(isInTunisia({ lat: Number.NaN, lng: 10 })).toBe(false);
  });
});

describe('the sort row (R26)', () => {
  it('lists the four orders in the order of the design', () => {
    expect(SORT_KEYS).toEqual(['best', 'distance', 'rating', 'price']);
  });

  it('chooses an order, and goes back to the order of the server when it is tapped again', () => {
    const best = pickSort(EMPTY_FILTERS, 'best');
    expect(best.sort).toBe('best');
    expect(pickSort(best, 'price').sort).toBe('price');
    expect(pickSort(best, 'best').sort).toBeNull();
  });

  it('"Meilleur choix" works without a position; "Le plus proche" needs one', () => {
    const best = pickSort(EMPTY_FILTERS, 'best');
    expect(needsPosition(best)).toBe(false);
    expect(buildProvidersPath({ ...base, filters: best })).toBe('/api/providers?sort=best');
    const nearest = pickSort(EMPTY_FILTERS, 'distance');
    expect(needsPosition(nearest)).toBe(true);
    expect(buildProvidersPath({ ...base, filters: nearest })).toBe('/api/providers');
  });
});
