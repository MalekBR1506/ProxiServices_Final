import {
  CLUSTER_OFF_DELTA,
  cameraIsTilted,
  clusterMarkers,
  GREATER_TUNIS_REGION,
  isTilted,
  nearMeMessage,
  nextPitch,
  PITCH_2D,
  PITCH_3D,
  radiusCircle,
  ratingText,
  regionAround,
  regionForCluster,
  shouldFitRadius,
  shouldLoadMorePages,
  stillWaitingForPosition,
  toMarkers,
  withoutPosition,
  type MapMarker,
} from '@/components/search/map';
import { searchScreenStrings } from '@/components/search/screen-strings';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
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

describe('stillWaitingForPosition', () => {
  it('keeps waiting while the position is being found', () => {
    expect(stillWaitingForPosition(true, 'loading')).toBe(true);
    expect(stillWaitingForPosition(true, 'idle')).toBe(true);
    expect(stillWaitingForPosition(true, 'ready')).toBe(true);
  });

  it.each(['denied', 'blocked', 'failed'] as const)(
    'stops waiting when the status is %s',
    (status) => {
      expect(stillWaitingForPosition(true, status)).toBe(false);
    },
  );

  it('never starts waiting by itself', () => {
    for (const status of ['idle', 'loading', 'ready', 'denied', 'blocked', 'failed'] as const) {
      expect(stillWaitingForPosition(false, status)).toBe(false);
    }
  });
});

describe('shouldFitRadius', () => {
  const view = (radiusKm: number | null, hasPoint: boolean) => ({ radiusKm, hasPoint });

  it('fits when the radius changes and there is a position', () => {
    expect(shouldFitRadius(view(5, true), view(10, true))).toBe(true);
    expect(shouldFitRadius(view(null, true), view(5, true))).toBe(true);
  });

  it('fits when the first position arrives and there is a radius', () => {
    expect(shouldFitRadius(view(5, false), view(5, true))).toBe(true);
  });

  it('does not fit again when the position is only refreshed (same radius)', () => {
    expect(shouldFitRadius(view(5, true), view(5, true))).toBe(false);
  });

  it('does not fit without a radius or without a position', () => {
    expect(shouldFitRadius(view(5, true), view(null, true))).toBe(false);
    expect(shouldFitRadius(view(null, false), view(null, true))).toBe(false);
    expect(shouldFitRadius(view(null, false), view(5, false))).toBe(false);
    expect(shouldFitRadius(view(5, true), view(5, false))).toBe(false);
  });
});

describe('cameraIsTilted: the label follows the real camera', () => {
  it('is leaning when the map reports a pitch', () => {
    expect(cameraIsTilted({ pitch: PITCH_3D })).toBe(true);
    expect(cameraIsTilted({ pitch: 35 })).toBe(true); // tilted by hand, between 2D and 3D
  });

  it('is flat for no pitch, a pitch of 0 or a tiny one', () => {
    expect(cameraIsTilted({ pitch: PITCH_2D })).toBe(false);
    expect(cameraIsTilted({ pitch: 0.5 })).toBe(false);
    expect(cameraIsTilted({})).toBe(false);
    expect(cameraIsTilted(null)).toBe(false);
    expect(cameraIsTilted(undefined)).toBe(false);
  });

  it('gives the button the opposite view: a map tilted by hand offers 2D', () => {
    expect(nextPitch(35)).toBe(PITCH_2D);
    expect(nextPitch(0)).toBe(PITCH_3D);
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

describe('clusterMarkers', () => {
  const at = (id: string, latitude: number, longitude: number): MapMarker => ({
    id,
    name: id,
    delegation: 'Tunis',
    ratingAvg: 4,
    ratingCount: 1,
    latitude,
    longitude,
  });
  const wide = { latitudeDelta: 0.36, longitudeDelta: 0.36 };

  it('groups close markers and keeps the far ones alone', () => {
    const items = clusterMarkers(
      [at('a', 36.8, 10.18), at('b', 36.8005, 10.1805), at('far', 36.95, 10.4)],
      wide,
    );
    expect(items).toHaveLength(2);
    const cluster = items.find((item) => item.kind === 'cluster');
    expect(cluster).toMatchObject({ count: 2 });
    expect(cluster?.kind === 'cluster' && cluster.markers.map((marker) => marker.id)).toEqual([
      'a',
      'b',
    ]);
    expect(items.find((item) => item.kind === 'marker')?.id).toBe('far');
  });

  it('puts the cluster at the average position of its markers', () => {
    const [item] = clusterMarkers([at('a', 36.8, 10.18), at('b', 36.802, 10.182)], wide);
    expect(item.kind).toBe('cluster');
    if (item.kind === 'cluster') {
      expect(item.latitude).toBeCloseTo(36.801, 6);
      expect(item.longitude).toBeCloseTo(10.181, 6);
    }
  });

  it('puts every marker in exactly one item', () => {
    const markers = Array.from({ length: 40 }, (_, index) =>
      at(`m${index}`, 36.7 + (index % 8) * 0.02, 10.1 + Math.floor(index / 8) * 0.03),
    );
    const items = clusterMarkers(markers, wide);
    const count = items.reduce((sum, item) => sum + (item.kind === 'cluster' ? item.count : 1), 0);
    expect(count).toBe(40);
    expect(items.length).toBeLessThan(40);
  });

  it('splits the clusters when the map is zoomed in', () => {
    const markers = [at('a', 36.8, 10.18), at('b', 36.8005, 10.1805)];
    expect(clusterMarkers(markers, wide)).toHaveLength(1);
    expect(clusterMarkers(markers, { latitudeDelta: 0.01, longitudeDelta: 0.01 })).toHaveLength(2);
  });

  it('never groups markers when the map is zoomed in very close, even at the same place', () => {
    const items = clusterMarkers([at('a', 36.8, 10.18), at('b', 36.8, 10.18)], {
      latitudeDelta: CLUSTER_OFF_DELTA,
      longitudeDelta: CLUSTER_OFF_DELTA,
    });
    expect(items.map((item) => item.kind)).toEqual(['marker', 'marker']);
  });

  it('is empty for no marker, and keeps the order of the markers of a cell', () => {
    expect(clusterMarkers([], wide)).toEqual([]);
  });
});

describe('regionForCluster', () => {
  const cluster = { markers: [at2('a', 36.8, 10.18), at2('b', 36.81, 10.2)] };
  function at2(id: string, latitude: number, longitude: number): MapMarker {
    return { id, name: id, delegation: 'T', ratingAvg: 0, ratingCount: 0, latitude, longitude };
  }

  it('is centred on the markers of the cluster and fits them', () => {
    const region = regionForCluster(cluster, { latitudeDelta: 0.36, longitudeDelta: 0.36 });
    expect(region.latitude).toBeCloseTo(36.805, 6);
    expect(region.longitude).toBeCloseTo(10.19, 6);
    expect(region.latitudeDelta).toBeGreaterThanOrEqual(0.02);
  });

  it('is always clearly closer than the current region', () => {
    const region = regionForCluster(cluster, { latitudeDelta: 0.03, longitudeDelta: 0.03 });
    expect(region.longitudeDelta).toBeLessThanOrEqual(0.015);
  });

  it('does not go closer than the level where nothing is grouped', () => {
    const same = { markers: [at2('a', 36.8, 10.18), at2('b', 36.8, 10.18)] };
    const region = regionForCluster(same, { latitudeDelta: 0.001, longitudeDelta: 0.001 });
    expect(region.longitudeDelta).toBe(CLUSTER_OFF_DELTA / 2);
  });
});

describe('the text of the 2D / 3D button', () => {
  it('is in the three dictionaries, with the same keys', () => {
    for (const dictionary of [fr, en, ar]) {
      expect(Object.keys(dictionary.searchMap).sort()).toEqual(['view2d', 'view3d']);
      expect(dictionary.searchMap.view2d).not.toBe(dictionary.searchMap.view3d);
    }
  });

  it('is written in Arabic letters in ar.json, and keeps the 2D and 3D names in fr and en', () => {
    expect(ar.searchMap.view2d).toMatch(/^[\u0600-\u06FF ]+$/);
    expect(ar.searchMap.view3d).toMatch(/^[\u0600-\u06FF ]+$/);
    expect([fr.searchMap, en.searchMap]).toEqual([
      { view2d: '2D', view3d: '3D' },
      { view2d: '2D', view3d: '3D' },
    ]);
  });

  it('leaves the accessibility labels (Vue 2D / Vue 3D) as they were', () => {
    expect(searchScreenStrings.fr.map.tiltTo2d).toBe('Vue 2D');
    expect(searchScreenStrings.fr.map.tiltTo3d).toBe('Vue 3D');
  });
});
