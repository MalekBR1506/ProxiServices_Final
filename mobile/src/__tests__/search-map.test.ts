import {
  GREATER_TUNIS_REGION,
  isTilted,
  nearMeMessage,
  nextPitch,
  PITCH_2D,
  PITCH_3D,
  radiusCircle,
  ratingText,
  regionAround,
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

describe('nearMeMessage', () => {
  it('says why there is no position, and the map keeps working', () => {
    const text = searchScreenStrings.fr;
    expect(nearMeMessage('denied', text)).toBe(text.map.nearDenied);
    expect(nearMeMessage('blocked', text)).toBe(text.map.nearBlocked);
    expect(nearMeMessage('failed', text)).toBe(text.map.nearFailed);
  });

  it('says nothing when the position is not asked, loading or found', () => {
    for (const status of ['idle', 'loading', 'ready'] as const) {
      expect(nearMeMessage(status, searchScreenStrings.fr)).toBeNull();
    }
  });
});

describe('regionAround', () => {
  const point = { lat: 36.8, lng: 10.18 };

  it('is centred on the position, about 5 km wide by default', () => {
    expect(regionAround(point)).toEqual({
      latitude: 36.8,
      longitude: 10.18,
      latitudeDelta: 0.05,
      longitudeDelta: 0.05,
    });
  });

  it('is wide enough for the radius of the filter, and never tighter than 0.02', () => {
    expect(regionAround(point, 10).latitudeDelta).toBeGreaterThan(0.2);
    expect(regionAround(point, 0.5).latitudeDelta).toBe(0.02);
    expect(regionAround(point, 25).latitudeDelta).toBeGreaterThan(
      regionAround(point, 10).latitudeDelta,
    );
  });
});

describe('radiusCircle', () => {
  const point = { lat: 36.8, lng: 10.18 };

  it('is a circle around the position, with the radius of the filter in metres', () => {
    expect(radiusCircle(point, 3)).toEqual({
      center: { latitude: 36.8, longitude: 10.18 },
      radiusMeters: 3000,
    });
    expect(radiusCircle(point, 0.5)?.radiusMeters).toBe(500);
  });

  it('is nothing without a position, without a radius or with a radius that is not positive', () => {
    expect(radiusCircle(null, 3)).toBeNull();
    expect(radiusCircle(point, null)).toBeNull();
    expect(radiusCircle(point, 0)).toBeNull();
    expect(radiusCircle(point, Number.NaN)).toBeNull();
  });
});

describe('the 2D / 3D tilt', () => {
  it('goes to 3D from a flat map and back to 2D from a tilted one', () => {
    expect(nextPitch(0)).toBe(PITCH_3D);
    expect(nextPitch(undefined)).toBe(PITCH_3D);
    expect(nextPitch(PITCH_3D)).toBe(PITCH_2D);
    expect(nextPitch(30)).toBe(PITCH_2D);
  });

  it('counts a tiny tilt as flat', () => {
    expect(isTilted(0)).toBe(false);
    expect(isTilted(undefined)).toBe(false);
    expect(isTilted(0.5)).toBe(false);
    expect(isTilted(45)).toBe(true);
  });
});
