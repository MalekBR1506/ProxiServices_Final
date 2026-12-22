import { GREATER_TUNIS, isValidCoordinates } from '@/components/provider/location';

import type { Point } from './filters';
import type { PositionStatus } from './useUserPosition';
import type { AppLocale } from '@/lib/locale';

import { formatRating } from './format';
import type { ScreenStrings } from './screen-strings';
import type { ProviderListItem } from './types';

// The map of the search ("Carte"): which providers become markers, and where the map starts. Without
// React, so it is tested in __tests__/search-map.test.ts.

// A provider on the map: only the fields the map needs. `latitude` and `longitude` are the saved
// position of the provider (a provider that has not set one has no marker).
export type MapMarker = Readonly<{
  id: string;
  name: string;
  delegation: string;
  ratingAvg: number;
  ratingCount: number;
  latitude: number;
  longitude: number;
}>;

export type MapRegion = Readonly<{
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}>;

// Where the map starts: the centre of Greater Tunis, wide enough for Tunis, Ariana, Ben Arous and Manouba.
export const GREATER_TUNIS_REGION: MapRegion = {
  latitude: GREATER_TUNIS.latitude,
  longitude: GREATER_TUNIS.longitude,
  latitudeDelta: 0.36,
  longitudeDelta: 0.36,
};

// The markers of the providers of the search: the same list as the "Liste" view (so they always match
// the filters), without the providers that have no position. A provider is on the map once.
export function toMarkers(items: readonly ProviderListItem[]): MapMarker[] {
  const seen = new Set<string>();
  const markers: MapMarker[] = [];
  for (const item of items) {
    if (seen.has(item.id)) continue;
    const position = { latitude: item.latitude, longitude: item.longitude };
    if (!isValidCoordinates(position)) continue;
    seen.add(item.id);
    markers.push({
      id: item.id,
      name: item.name,
      delegation: item.delegation,
      ratingAvg: item.ratingAvg,
      ratingCount: item.ratingCount,
      latitude: position.latitude,
      longitude: position.longitude,
    });
  }
  return markers;
}

// The line under the name in the callout: "4,8 · 12 avis", or "Pas encore d’avis" when there is none.
export function ratingText(
  marker: Pick<MapMarker, 'ratingAvg' | 'ratingCount'>,
  locale: AppLocale,
  text: ScreenStrings,
): string {
  if (marker.ratingCount <= 0) return text.map.noReviews;
  return text.map.rating
    .replace('{rating}', formatRating(marker.ratingAvg, locale))
    .replace('{n}', String(marker.ratingCount));
}

// The map shows every result, not only the first page: while the map is open and the search has more
// pages, the next page is asked (one at a time, and not again after a failure: the retry is a button).
export function shouldLoadMorePages(
  state: Readonly<{ mapOpen: boolean; hasMore: boolean; loadingMore: boolean; failed: boolean }>,
): boolean {
  return state.mapOpen && state.hasMore && !state.loadingMore && !state.failed;
}

// How many results have no marker because the provider has not set a position.
export function withoutPosition(
  items: readonly Pick<ProviderListItem, 'id'>[],
  markers: readonly Pick<MapMarker, 'id'>[],
): number {
  const ids = new Set(items.map((item) => item.id));
  return Math.max(0, ids.size - markers.length);
}

// The short message under the map when "Près de moi" did not give a position. The map keeps working:
// null when there is nothing to say (not asked yet, loading or found).
export function nearMeMessage(status: PositionStatus, text: ScreenStrings): string | null {
  if (status === 'denied') return text.map.nearDenied;
  if (status === 'blocked') return text.map.nearBlocked;
  if (status === 'failed') return text.map.nearFailed;
  return null;
}

// "Près de moi" was tapped while there was no position, so the map waits for one. When the permission
// is refused (denied, blocked) or the position can not be read (failed), it stops waiting: a position
// that arrives later, without a new tap, must not move the map.
export function stillWaitingForPosition(waiting: boolean, status: PositionStatus): boolean {
  return waiting && status !== 'denied' && status !== 'blocked' && status !== 'failed';
}

// What the map saw the last time it looked at the radius: the radius of the filter, and whether the
// phone had a position.
export type RadiusView = Readonly<{ radiusKm: number | null; hasPoint: boolean }>;

// Should the map zoom to show the whole circle of the radius? Only when there is a circle, and either
// the radius changed or the first position just arrived. A refreshed position (same radius, there was
// already a position) must not move the map under the finger of the user.
export function shouldFitRadius(previous: RadiusView, next: RadiusView): boolean {
  if (next.radiusKm === null || !next.hasPoint) return false;
  return previous.radiusKm !== next.radiusKm || !previous.hasPoint;
}

// The region to show around a position: about 5 km wide, or wide enough for the radius of the filter
// (the circle of the radius fits in it).
export function regionAround(point: Point, radiusKm: number | null = null): MapRegion {
  const KM_PER_DEGREE = 111;
  const delta = radiusKm === null ? 0.05 : Math.max(0.02, (radiusKm * 2 * 1.4) / KM_PER_DEGREE);
  return { latitude: point.lat, longitude: point.lng, latitudeDelta: delta, longitudeDelta: delta };
}

// The circle of the radius filter, around the position of the phone: nothing without a radius or a position.
export function radiusCircle(
  point: Point | null,
  radiusKm: number | null,
): { center: { latitude: number; longitude: number }; radiusMeters: number } | null {
  if (point === null || radiusKm === null || !(radiusKm > 0)) return null;
  return { center: { latitude: point.lat, longitude: point.lng }, radiusMeters: radiusKm * 1000 };
}

// The tilt of the camera: flat (2D) or leaning (3D). The button says what it will do: when the map is
// flat it offers the 3D view, and the other way round.
export const PITCH_2D = 0;
export const PITCH_3D = 60;

export function isTilted(pitch: number | undefined): boolean {
  return (pitch ?? 0) > 1;
}

// Is the map leaning, according to the camera that the map itself reports? The label of the button
// follows this, not a state of its own: the user can tilt the map with two fingers, and a move of the
// map (like "Près de moi") can lay it flat again.
export function cameraIsTilted(camera: Readonly<{ pitch?: number }> | null | undefined): boolean {
  return isTilted(camera?.pitch);
}

export function nextPitch(pitch: number | undefined): number {
  return isTilted(pitch) ? PITCH_2D : PITCH_3D;
}

// ---------- clusters ----------
// Markers that are close on the screen are grouped in one round marker with their number (written by
// hand, no library): the visible region is cut in a grid, and the markers of one cell are one cluster.

// The map is cut in about this many cells across. The cells are squares in degrees, anchored at 0, so a
// marker stays in the same cell while the map is panned.
export const CLUSTER_CELLS_ACROSS = 6;
// Zoomed in this far (about 400 m across) nothing is grouped: markers at the same place stay apart.
export const CLUSTER_OFF_DELTA = 0.004;

export type Cluster = Readonly<{
  kind: 'cluster';
  id: string;
  latitude: number;
  longitude: number;
  count: number;
  markers: readonly MapMarker[];
}>;
export type SingleMarker = Readonly<{ kind: 'marker'; id: string; marker: MapMarker }>;
export type MapItem = SingleMarker | Cluster;

// What the map draws for these markers in this region: single markers, and clusters where two or more
// markers fall in the same cell. Every marker is in exactly one item.
export function clusterMarkers(
  markers: readonly MapMarker[],
  region: Pick<MapRegion, 'latitudeDelta' | 'longitudeDelta'>,
): MapItem[] {
  const single = (marker: MapMarker): SingleMarker => ({
    kind: 'marker',
    id: marker.id,
    marker,
  });
  if (region.longitudeDelta <= CLUSTER_OFF_DELTA || !(region.longitudeDelta > 0)) {
    return markers.map(single);
  }

  const cell = region.longitudeDelta / CLUSTER_CELLS_ACROSS;
  const cells = new Map<string, MapMarker[]>();
  for (const marker of markers) {
    const key = `${Math.floor(marker.latitude / cell)}:${Math.floor(marker.longitude / cell)}`;
    const members = cells.get(key);
    if (members) members.push(marker);
    else cells.set(key, [marker]);
  }

  return [...cells.entries()].map(([key, members]) => {
    if (members.length === 1) return single(members[0]);
    const latitude = members.reduce((sum, marker) => sum + marker.latitude, 0) / members.length;
    const longitude = members.reduce((sum, marker) => sum + marker.longitude, 0) / members.length;
    return {
      kind: 'cluster' as const,
      id: `cluster:${key}:${members.length}`,
      latitude,
      longitude,
      count: members.length,
      markers: members,
    };
  });
}

// The region to go to when a cluster is tapped: it fits the markers of the cluster, and is always
// clearly closer than the current one (so tapping again keeps zooming and the markers split at last).
export function regionForCluster(
  cluster: Pick<Cluster, 'markers'>,
  current: Pick<MapRegion, 'latitudeDelta' | 'longitudeDelta'>,
): MapRegion {
  const lats = cluster.markers.map((marker) => marker.latitude);
  const lngs = cluster.markers.map((marker) => marker.longitude);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const fit = Math.max(maxLat - minLat, maxLng - minLng) * 1.6;
  const delta = Math.max(CLUSTER_OFF_DELTA / 2, Math.min(fit, current.longitudeDelta * 0.5));
  return {
    latitude: (minLat + maxLat) / 2,
    longitude: (minLng + maxLng) / 2,
    latitudeDelta: delta,
    longitudeDelta: delta,
  };
}
