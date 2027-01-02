import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { haversineKm } from '@/lib/search/distance';
import { areaCentre, inServiceArea, pointInPolygon, reachKm } from '@/lib/search/geo';
import type { LngLat, ServiceArea } from '@/lib/validation/service-area';

import { createProvider, fakeFindMany, resetFixtures } from '../helpers/providers';

// R15: the service area in the search (lib/search/geo.ts and GET /api/providers). A provider with an
// area is found when the point is inside it; one without an area keeps the radius around its base.

const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

// The centre of Tunis.
const TUNIS = { latitude: 36.8065, longitude: 10.1815 };
const at = (latitude: number, longitude: number) => ({ latitude, longitude });
const circle = (center: LngLat, radiusKm: number): ServiceArea => ({
  type: 'circle',
  center,
  radiusKm,
});
const polygon = (ring: LngLat[]): ServiceArea => ({ type: 'Polygon', coordinates: [ring] });

// A square around Tunis: from 10.1 to 10.3 east, from 36.75 to 36.9 north.
const SQUARE: LngLat[] = [
  [10.1, 36.75],
  [10.3, 36.75],
  [10.3, 36.9],
  [10.1, 36.9],
  [10.1, 36.75],
];
// An L shape: the square without its north-east quarter (a concave polygon).
const L_SHAPE: LngLat[] = [
  [10.1, 36.75],
  [10.3, 36.75],
  [10.3, 36.825],
  [10.2, 36.825],
  [10.2, 36.9],
  [10.1, 36.9],
  [10.1, 36.75],
];

beforeEach(() => {
  resetFixtures();
  findMany.mockReset();
});

describe('a circle (haversine)', () => {
  const area = circle([10.1815, 36.8065], 10);

  it('contains the centre and a point 9 km away, not a point 11 km away', () => {
    expect(inServiceArea(TUNIS, area)).toBe(true);
    // 0.081 degree of latitude is about 9 km, 0.099 about 11 km.
    expect(inServiceArea(at(36.8065 + 0.081, 10.1815), area)).toBe(true);
    expect(inServiceArea(at(36.8065 + 0.099, 10.1815), area)).toBe(false);
  });

  it('contains a point exactly on its edge', () => {
    const edge = at(36.8065 + 0.05, 10.1815 + 0.05);
    const exact = circle([10.1815, 36.8065], haversineKm(TUNIS, edge));
    expect(inServiceArea(edge, exact)).toBe(true);
  });

  it('uses the real distance, not degrees: east and north are not the same in degrees', () => {
    // At 36.8 N, one degree of longitude is about 89 km, one degree of latitude about 111 km.
    const east = at(36.8065, 10.1815 + 0.11); // about 9.8 km
    const north = at(36.8065 + 0.11, 10.1815); // about 12.2 km
    expect(inServiceArea(east, area)).toBe(true);
    expect(inServiceArea(north, area)).toBe(false);
  });
});

describe('a polygon (ray casting)', () => {
  it('contains a point inside, not a point outside', () => {
    expect(pointInPolygon(TUNIS, SQUARE)).toBe(true);
    expect(pointInPolygon(at(36.95, 10.2), SQUARE)).toBe(false);
    expect(pointInPolygon(at(36.8, 10.35), SQUARE)).toBe(false);
  });

  it('counts a point on a side or on a corner as inside', () => {
    expect(pointInPolygon(at(36.75, 10.2), SQUARE)).toBe(true);
    expect(pointInPolygon(at(36.8, 10.1), SQUARE)).toBe(true);
    expect(pointInPolygon(at(36.9, 10.3), SQUARE)).toBe(true);
  });

  it('handles a concave zone: the missing corner of an L is outside', () => {
    expect(pointInPolygon(at(36.78, 10.25), L_SHAPE)).toBe(true);
    expect(pointInPolygon(at(36.87, 10.15), L_SHAPE)).toBe(true);
    expect(pointInPolygon(at(36.87, 10.25), L_SHAPE)).toBe(false);
  });

  it('is not fooled by a ray that passes through a corner', () => {
    // The ray to the east from this point goes exactly through the corner (10.2, 36.825).
    expect(pointInPolygon(at(36.825, 10.15), L_SHAPE)).toBe(true);
    expect(pointInPolygon(at(36.825, 10.05), L_SHAPE)).toBe(false);
  });

  it('works for a triangle, in both directions of the ring', () => {
    const triangle: LngLat[] = [
      [10.1, 36.7],
      [10.3, 36.7],
      [10.2, 36.9],
      [10.1, 36.7],
    ];
    expect(pointInPolygon(at(36.75, 10.2), triangle)).toBe(true);
    expect(pointInPolygon(at(36.75, 10.2), [...triangle].reverse())).toBe(true);
    expect(pointInPolygon(at(36.85, 10.12), triangle)).toBe(false);
  });
});

describe('reachKm: who works at the point, and at what distance', () => {
  it('a provider with an area: inside gives the distance to its base, outside gives null', () => {
    const provider = { latitude: 36.85, longitude: 10.2, serviceArea: polygon(SQUARE) };
    expect(reachKm(TUNIS, provider, 10)).toBeCloseTo(haversineKm(TUNIS, at(36.85, 10.2)));
    expect(reachKm(at(36.95, 10.2), provider, 50)).toBeNull();
  });

  it('a provider with an area ignores the radius of the search', () => {
    // Its base is 20 km away, but the point is in its 30 km circle.
    const base = at(36.8065 + 0.18, 10.1815);
    const provider = { ...base, serviceArea: circle([10.1815, 36.8065 + 0.18], 30) };
    expect(reachKm(TUNIS, provider, 5)).toBeCloseTo(haversineKm(TUNIS, base));
  });

  it('a provider with an area but no base: the distance is to the middle of the area', () => {
    const provider = { latitude: null, longitude: null, serviceArea: polygon(SQUARE) };
    expect(areaCentre(polygon(SQUARE))).toEqual(at(36.825, 10.2));
    expect(reachKm(TUNIS, provider, 10)).toBeCloseTo(haversineKm(TUNIS, at(36.825, 10.2)));
  });

  it('a provider without an area keeps the radius around its base (the fallback)', () => {
    const near = { latitude: 36.83, longitude: 10.23, serviceArea: null }; // about 5 km
    expect(reachKm(TUNIS, near, 10)).toBeCloseTo(haversineKm(TUNIS, at(36.83, 10.23)));
    expect(reachKm(TUNIS, near, 4)).toBeNull();
    expect(reachKm(TUNIS, { latitude: null, longitude: null, serviceArea: null }, 100)).toBeNull();
  });
});

async function search(query: string) {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  return { status: response.status, body: await response.json() };
}
const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id).sort();
const AT_TUNIS = `lat=${TUNIS.latitude}&lng=${TUNIS.longitude}`;

describe('GET /api/providers with service areas', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([
        // Base far away (Bizerte, about 60 km), but its drawn square covers Tunis.
        createProvider({ id: 'square-far', lat: 37.27, lng: 9.87, serviceArea: polygon(SQUARE) }),
        // Base in Tunis, but its zone is only La Marsa: Tunis is outside it.
        createProvider({
          id: 'marsa-only',
          lat: 36.8065,
          lng: 10.1815,
          serviceArea: circle([10.3247, 36.8782], 5),
        }),
        // No area, base about 5 km away: the radius decides.
        createProvider({ id: 'near-no-area', lat: 36.83, lng: 10.23 }),
        // No area, base about 15 km away.
        createProvider({ id: 'far-no-area', lat: 36.8782, lng: 10.3247 }),
        // An area and no base position.
        createProvider({ id: 'area-no-base', serviceArea: circle([10.19, 36.81], 8) }),
        // No area and no base: never found with a point.
        createProvider({ id: 'nothing' }),
      ]),
    );
  });

  it('finds the providers whose area contains the point, and the others by the radius', async () => {
    const { status, body } = await search(`?${AT_TUNIS}&radius=10`);
    expect(status).toBe(200);
    expect(ids(body)).toEqual(['area-no-base', 'near-no-area', 'square-far']);
    expect(body.total).toBe(3);
  });

  it('with a bigger radius, only the providers without an area are added', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=20`);
    expect(ids(body)).toEqual(['area-no-base', 'far-no-area', 'near-no-area', 'square-far']);
  });

  it('measures the distance to the base, or to the middle of the area without a base', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=10&sort=distance`);
    const distances = Object.fromEntries(
      body.items.map((item: { id: string; distanceKm: number }) => [item.id, item.distanceKm]),
    );
    expect(distances['square-far']).toBeCloseTo(
      Math.round(haversineKm(TUNIS, at(37.27, 9.87)) * 10) / 10,
    );
    expect(distances['area-no-base']).toBeCloseTo(
      Math.round(haversineKm(TUNIS, at(36.81, 10.19)) * 10) / 10,
    );
    expect(body.items.map((item: { id: string }) => item.id)).toEqual([
      'area-no-base',
      'near-no-area',
      'square-far',
    ]);
  });

  it('asks the database for the box of the radius OR a service area', async () => {
    await search(`?${AT_TUNIS}&radius=10`);
    const { where } = findMany.mock.calls[0][0];
    expect(where.AND).toHaveLength(1);
    const [box, withArea] = where.AND[0].OR;
    expect(Object.keys(box).sort()).toEqual(['latitude', 'longitude']);
    expect(Object.keys(withArea)).toEqual(['serviceArea']);
  });

  it('does not look at the areas without a point', async () => {
    const { body } = await search('');
    expect(body.total).toBe(6);
    expect(findMany.mock.calls[0][0].where.AND).toBeUndefined();
  });

  it('treats a stored area that breaks the rules as no area (the radius decides)', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({
          id: 'broken',
          lat: 36.83,
          lng: 10.23,
          serviceArea: { type: 'circle', center: [10.18, 36.8], radiusKm: 900 },
        }),
      ]),
    );
    expect(ids((await search(`?${AT_TUNIS}&radius=10`)).body)).toEqual(['broken']);
    expect(ids((await search(`?${AT_TUNIS}&radius=4`)).body)).toEqual([]);
  });
});

describe('GET /api/providers: the place of the point (R26)', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([createProvider({ id: 'a', lat: 36.83, lng: 10.23 })]),
    );
  });

  it('says the governorate and the area of the point that was searched', async () => {
    const { body } = await search('?lat=36.8782&lng=10.3247&radius=10');
    expect(body.place).toEqual({ governorate: 'TUNIS', area: 'La Marsa' });
  });

  it('has no place without a point', async () => {
    const { body } = await search('');
    expect(body.place).toBeUndefined();
  });

  it('refuses a point outside Tunisia', async () => {
    const { status, body } = await search('?lat=41.9&lng=12.5');
    expect(status).toBe(400);
    expect(body.error.code).toBe('OUTSIDE_TUNISIA');
  });
});
