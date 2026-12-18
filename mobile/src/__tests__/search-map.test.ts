import {
  GREATER_TUNIS_REGION,
  ratingText,
  shouldLoadMorePages,
  toMarkers,
  withoutPosition,
} from '@/components/search/map';
import { searchScreenStrings } from '@/components/search/screen-strings';
import type { ProviderListItem } from '@/components/search/types';

// The providers that become markers on the map of the search.

function provider(over: Partial<ProviderListItem> = {}): ProviderListItem {
  return {
    id: 'p1',
    name: 'Sami Trabelsi',
    bio: '',
    delegation: 'La Marsa',
    latitude: 36.8782,
    longitude: 10.3247,
    ratingAvg: 4.8,
    ratingCount: 12,
    categories: [],
    services: [],
    ...over,
  };
}

describe('toMarkers', () => {
  it('makes one marker per provider with a position, in the order of the list', () => {
    const markers = toMarkers([provider(), provider({ id: 'p2', name: 'Nadia', latitude: 36.8 })]);
    expect(markers.map((marker) => marker.id)).toEqual(['p1', 'p2']);
    expect(markers[0]).toEqual({
      id: 'p1',
      name: 'Sami Trabelsi',
      delegation: 'La Marsa',
      ratingAvg: 4.8,
      ratingCount: 12,
      latitude: 36.8782,
      longitude: 10.3247,
    });
  });

  it('leaves out a provider without a position, or with an impossible one', () => {
    const markers = toMarkers([
      provider({ id: 'none', latitude: null, longitude: null }),
      provider({ id: 'half', longitude: null }),
      provider({ id: 'bad', latitude: 120 }),
      provider({ id: 'nan', latitude: Number.NaN }),
      provider({ id: 'ok' }),
    ]);
    expect(markers.map((marker) => marker.id)).toEqual(['ok']);
  });

  it('shows a provider once, even when the list has it twice', () => {
    expect(toMarkers([provider(), provider()])).toHaveLength(1);
  });

  it('is empty for an empty list', () => {
    expect(toMarkers([])).toEqual([]);
  });
});

describe('the starting region', () => {
  it('is centred on Greater Tunis and wide enough for the four governorates', () => {
    expect(GREATER_TUNIS_REGION.latitude).toBeCloseTo(36.8065, 3);
    expect(GREATER_TUNIS_REGION.longitude).toBeCloseTo(10.1815, 3);
    expect(GREATER_TUNIS_REGION.latitudeDelta).toBeGreaterThanOrEqual(0.3);
  });
});

describe('ratingText', () => {
  const marker = { ratingAvg: 4.8, ratingCount: 12 };

  it('shows the rating and the number of reviews in each language', () => {
    expect(ratingText(marker, 'fr', searchScreenStrings.fr)).toBe('4,8 · 12 avis');
    expect(ratingText(marker, 'en', searchScreenStrings.en)).toBe('4.8 · 12 reviews');
    expect(ratingText(marker, 'ar', searchScreenStrings.ar)).toBe('4,8 · 12 تقييم');
  });

  it('says there is no review yet when there is none', () => {
    expect(ratingText({ ratingAvg: 0, ratingCount: 0 }, 'fr', searchScreenStrings.fr)).toBe(
      'Pas encore d’avis',
    );
  });
});

describe('shouldLoadMorePages', () => {
  const open = { mapOpen: true, hasMore: true, loadingMore: false, failed: false };

  it('asks the next page while the map is open and there is one', () => {
    expect(shouldLoadMorePages(open)).toBe(true);
  });

  it('does not ask when the list is open, nothing is left, a page is loading, or one failed', () => {
    expect(shouldLoadMorePages({ ...open, mapOpen: false })).toBe(false);
    expect(shouldLoadMorePages({ ...open, hasMore: false })).toBe(false);
    expect(shouldLoadMorePages({ ...open, loadingMore: true })).toBe(false);
    expect(shouldLoadMorePages({ ...open, failed: true })).toBe(false);
  });
});

describe('withoutPosition', () => {
  it('counts the results that have no marker', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(withoutPosition(items, [{ id: 'a' }])).toBe(2);
    expect(withoutPosition(items, [{ id: 'a' }, { id: 'b' }, { id: 'c' }])).toBe(0);
    expect(withoutPosition([], [])).toBe(0);
  });
});

describe('markers follow the filters', () => {
  it('are rebuilt from whatever list the search gives, so a new filter changes them', () => {
    const all = [provider({ id: 'a' }), provider({ id: 'b' }), provider({ id: 'c' })];
    const filtered = all.filter((item) => item.id !== 'b');
    expect(toMarkers(all).map((marker) => marker.id)).toEqual(['a', 'b', 'c']);
    expect(toMarkers(filtered).map((marker) => marker.id)).toEqual(['a', 'c']);
  });
});
