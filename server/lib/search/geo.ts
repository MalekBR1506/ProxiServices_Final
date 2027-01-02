import type { LngLat, ServiceArea } from '@/lib/validation/service-area';

import { haversineKm, type Point } from './distance';

// The service area in the search (R15): does a provider work at the point of the client? Without
// Prisma, so it is tested in tests/search/service-area.test.ts.
//  - A provider with a circle: the client is at most `radiusKm` from the centre (haversine).
//  - A provider with a polygon: the client is inside it (ray casting). A point on a side counts as
//    inside.
//  - A provider without an area: the old rule, its base position is within the radius of the search.
// The radius of the search only applies to providers without an area: a provider that drew its zone
// is found everywhere in it, and nowhere else.

// A point exactly on the side [a, b] (with a very small margin for the rounding of decimal numbers).
function onSide(point: LngLat, a: LngLat, b: LngLat): boolean {
  const EPSILON = 1e-12;
  const cross = (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
  if (Math.abs(cross) > EPSILON) return false;
  return (
    Math.min(a[0], b[0]) - EPSILON <= point[0] &&
    point[0] <= Math.max(a[0], b[0]) + EPSILON &&
    Math.min(a[1], b[1]) - EPSILON <= point[1] &&
    point[1] <= Math.max(a[1], b[1]) + EPSILON
  );
}

// Ray casting: a ray from the point to the east crosses the sides of the ring an odd number of times
// when the point is inside. The ring is closed (the last point is the first). Degrees are used as a
// flat plane: fine for a zone of a few tens of kilometres, far from the poles and the 180° line.
export function pointInPolygon(point: Point, ring: readonly LngLat[]): boolean {
  const p: LngLat = [point.longitude, point.latitude];
  let inside = false;
  for (let i = 0; i < ring.length - 1; i += 1) {
    const a = ring[i];
    const b = ring[i + 1];
    if (onSide(p, a, b)) return true;
    const crosses = a[1] > p[1] !== b[1] > p[1];
    if (crosses) {
      const x = a[0] + ((p[1] - a[1]) * (b[0] - a[0])) / (b[1] - a[1]);
      if (p[0] < x) inside = !inside;
    }
  }
  return inside;
}

export function inServiceArea(point: Point, area: ServiceArea): boolean {
  if (area.type === 'circle') {
    const [longitude, latitude] = area.center;
    return haversineKm(point, { latitude, longitude }) <= area.radiusKm;
  }
  return pointInPolygon(point, area.coordinates[0]);
}

// The middle of the area: the centre of the circle, the average of the corners of the polygon. Used
// for the distance of a provider that has an area but no base position.
export function areaCentre(area: ServiceArea): Point {
  if (area.type === 'circle') return { latitude: area.center[1], longitude: area.center[0] };
  const corners = area.coordinates[0].slice(0, -1);
  return {
    latitude: corners.reduce((sum, corner) => sum + corner[1], 0) / corners.length,
    longitude: corners.reduce((sum, corner) => sum + corner[0], 0) / corners.length,
  };
}

export type Reachable = Readonly<{
  latitude: number | null;
  longitude: number | null;
  serviceArea: ServiceArea | null;
}>;

// The distance (km) shown and sorted for a provider that works at `point`, or null when it does not.
// The distance is measured to the base position of the provider, or to the middle of its area when it
// has no base position.
export function reachKm(point: Point, provider: Reachable, radiusKm: number): number | null {
  const base =
    provider.latitude === null || provider.longitude === null
      ? null
      : { latitude: provider.latitude, longitude: provider.longitude };
  if (provider.serviceArea !== null) {
    if (!inServiceArea(point, provider.serviceArea)) return null;
    return haversineKm(point, base ?? areaCentre(provider.serviceArea));
  }
  if (base === null) return null;
  const distance = haversineKm(point, base);
  return distance <= radiusKm ? distance : null;
}
