import { z } from 'zod';

import type { Point } from '@/lib/geo';

// The service area of a provider (R15, docs/database.md "Service area"): where the provider works.
// Either a circle or a GeoJSON Polygon, stored in provider_profiles.serviceArea (JSON). The order of a
// point is GeoJSON's: [longitude, latitude]. The Tunisia check is done by the route (400
// OUTSIDE_TUNISIA), on every point of serviceAreaPoints.

export const SERVICE_AREA_RADIUS_MIN_KM = 5;
export const SERVICE_AREA_RADIUS_MAX_KM = 50;
// Different points of a polygon (the closing point, equal to the first, is not counted).
export const SERVICE_AREA_POLYGON_MIN_POINTS = 3;
export const SERVICE_AREA_POLYGON_MAX_POINTS = 50;

export type LngLat = [number, number];
export type CircleArea = { type: 'circle'; center: LngLat; radiusKm: number };
export type PolygonArea = { type: 'Polygon'; coordinates: LngLat[][] };
export type ServiceArea = CircleArea | PolygonArea;

const lngLat = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)], {
  error: 'Must be a point [longitude, latitude]',
});

const circleSchema = z
  .object({
    type: z.literal('circle'),
    center: lngLat,
    radiusKm: z
      .number({ error: 'Must be a number' })
      .min(SERVICE_AREA_RADIUS_MIN_KM, `Must be at least ${SERVICE_AREA_RADIUS_MIN_KM}`)
      .max(SERVICE_AREA_RADIUS_MAX_KM, `Must be at most ${SERVICE_AREA_RADIUS_MAX_KM}`),
  })
  .strict();

const samePoint = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1];

// Below this (in square degrees, far under one square metre), the points are on one line: the sum of
// the shoelace is not exactly 0 for points on a line, because of the rounding of decimal numbers.
const FLAT_AREA = 1e-10;

// Twice the signed area of a ring (shoelace), in square degrees: 0 when every point is on one line.
function ringArea(ring: readonly LngLat[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i += 1) {
    sum += ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1];
  }
  return sum;
}

function orientation(a: LngLat, b: LngLat, c: LngLat): number {
  const value = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  return value === 0 ? 0 : value > 0 ? 1 : -1;
}

// Do the segments [a, b] and [c, d] cross (or touch)? Only used for segments that share no end.
function segmentsMeet(a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  const onSegment = (p: LngLat, q: LngLat, r: LngLat) =>
    Math.min(p[0], r[0]) <= q[0] &&
    q[0] <= Math.max(p[0], r[0]) &&
    Math.min(p[1], r[1]) <= q[1] &&
    q[1] <= Math.max(p[1], r[1]);
  return (
    (o1 === 0 && onSegment(a, c, b)) ||
    (o2 === 0 && onSegment(a, d, b)) ||
    (o3 === 0 && onSegment(c, a, d)) ||
    (o4 === 0 && onSegment(c, b, d))
  );
}

// Does the closed ring cross itself? Each side is compared with every side that is not next to it.
export function ringCrossesItself(ring: readonly LngLat[]): boolean {
  const sides = ring.length - 1;
  for (let i = 0; i < sides; i += 1) {
    for (let j = i + 1; j < sides; j += 1) {
      const neighbours = j === i + 1 || (i === 0 && j === sides - 1);
      if (neighbours) continue;
      if (segmentsMeet(ring[i], ring[i + 1], ring[j], ring[j + 1])) return true;
    }
  }
  return false;
}

const polygonSchema = z
  .object({
    type: z.literal('Polygon'),
    // One ring only: a zone with a hole is not needed by the app.
    coordinates: z
      .array(z.array(lngLat, { error: 'Must be a list of points' }), {
        error: 'Must be a list with one ring',
      })
      .length(1, 'Must have exactly one ring'),
  })
  .strict()
  .superRefine((polygon, context) => {
    const ring = polygon.coordinates[0];
    const path = ['coordinates'];
    const points = ring.length - 1;
    if (ring.length < 2 || !samePoint(ring[0], ring[ring.length - 1])) {
      context.addIssue({ code: 'custom', path, message: 'The last point must be the first one' });
      return;
    }
    if (points < SERVICE_AREA_POLYGON_MIN_POINTS || points > SERVICE_AREA_POLYGON_MAX_POINTS) {
      context.addIssue({
        code: 'custom',
        path,
        message: `Must have ${SERVICE_AREA_POLYGON_MIN_POINTS} to ${SERVICE_AREA_POLYGON_MAX_POINTS} points`,
      });
      return;
    }
    const keys = new Set(ring.slice(0, -1).map(([lng, lat]) => `${lng},${lat}`));
    if (keys.size !== points) {
      context.addIssue({ code: 'custom', path, message: 'A point appears twice' });
      return;
    }
    if (Math.abs(ringArea(ring)) < FLAT_AREA) {
      context.addIssue({ code: 'custom', path, message: 'The points must not be on one line' });
      return;
    }
    if (ringCrossesItself(ring)) {
      context.addIssue({ code: 'custom', path, message: 'The sides must not cross' });
    }
  });

export const serviceAreaSchema = z.discriminatedUnion('type', [circleSchema, polygonSchema], {
  error: "Must be a circle or a Polygon (type 'circle' or 'Polygon')",
});

// The points that must be in Tunisia: the centre of a circle, every corner of a polygon.
export function serviceAreaPoints(area: ServiceArea): Point[] {
  const corners = area.type === 'circle' ? [area.center] : area.coordinates[0];
  return corners.map(([longitude, latitude]) => ({ latitude, longitude }));
}

// What a client sees (the public page of a provider): the centre and the corners rounded to 0.01°,
// about 1 km, so the zone never shows a more exact place than the app already shows. The app says the
// zone is approximate. The radius is kept.
export const PUBLIC_ROUNDING_DEGREES = 0.01;

const roundPublic = (value: number) =>
  Number((Math.round(value / PUBLIC_ROUNDING_DEGREES) * PUBLIC_ROUNDING_DEGREES).toFixed(2));

export function publicServiceArea(area: ServiceArea | null): ServiceArea | null {
  if (area === null) return null;
  if (area.type === 'circle') {
    return {
      type: 'circle',
      center: [roundPublic(area.center[0]), roundPublic(area.center[1])],
      radiusKm: area.radiusKm,
    };
  }
  return {
    type: 'Polygon',
    coordinates: [
      area.coordinates[0].map(([lng, lat]): LngLat => [roundPublic(lng), roundPublic(lat)]),
    ],
  };
}

// The area read from the database: the JSON column is checked again, so a value written by hand that
// breaks the rules is treated as no area (the radius filter) instead of breaking the search.
export function parseServiceArea(value: unknown): ServiceArea | null {
  if (value === null || value === undefined) return null;
  const parsed = serviceAreaSchema.safeParse(value);
  return parsed.success ? (parsed.data as ServiceArea) : null;
}
