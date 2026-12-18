import { GREATER_TUNIS_REGION, toMarkers } from '@/components/search/map';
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
