import { describe, expect, it } from 'vitest';

import {
  haversineKm as geoHaversine,
  isInTunisia,
  outsideTunisiaResponse,
  TUNISIA_BOUNDS,
} from '@/lib/geo';
import { haversineKm as searchHaversine } from '@/lib/search/distance';

// The Tunisia check of lib/geo. It is a rectangle around the country (no border data in the repo):
// these tests pin what it accepts and refuses, including its known limit.

const at = (latitude: number, longitude: number) => ({ latitude, longitude });

describe('isInTunisia: places in Tunisia', () => {
  it.each([
    ['Tunis', at(36.8065, 10.1815)],
    ['Bizerte (north)', at(37.2744, 9.8739)],
    ['Tabarka (north-west)', at(36.9544, 8.758)],
    ['Sfax', at(34.7406, 10.7603)],
    ['Djerba (Houmt Souk)', at(33.8758, 10.8575)],
    ['Kerkennah', at(34.7, 11.2)],
    ['Tozeur (west)', at(33.9197, 8.1335)],
    ['Ras Jedir (east, at the Libyan border)', at(33.15, 11.56)],
    ['Borj El Khadra (south)', at(30.25, 9.55)],
  ])('accepts %s', (_name, point) => {
    expect(isInTunisia(point)).toBe(true);
  });

  it('accepts the edges of the rectangle (they are inclusive)', () => {
    const { minLatitude, maxLatitude, minLongitude, maxLongitude } = TUNISIA_BOUNDS;
    expect(isInTunisia(at(minLatitude, minLongitude))).toBe(true);
    expect(isInTunisia(at(maxLatitude, maxLongitude))).toBe(true);
  });
});

describe('isInTunisia: places abroad', () => {
  it.each([
    ['Paris', at(48.8566, 2.3522)],
    ['Rome', at(41.9028, 12.4964)],
    ['Algiers', at(36.7538, 3.0588)],
    ['Annaba (Algeria, north of the box)', at(36.9, 7.4)],
    ['Tripoli', at(32.8872, 13.1913)],
    ['Lampedusa', at(35.5, 12.6)],
    ['Pantelleria', at(36.83, 11.94)],
    ['the far south of the Sahara', at(29.5, 9.5)],
    ['the point 0, 0', at(0, 0)],
  ])('refuses %s', (_name, point) => {
    expect(isInTunisia(point)).toBe(false);
  });

  it('refuses a point just outside each side of the rectangle', () => {
    const { minLatitude, maxLatitude, minLongitude, maxLongitude } = TUNISIA_BOUNDS;
    expect(isInTunisia(at(minLatitude - 0.001, 9))).toBe(false);
    expect(isInTunisia(at(maxLatitude + 0.001, 9))).toBe(false);
    expect(isInTunisia(at(35, minLongitude - 0.001))).toBe(false);
    expect(isInTunisia(at(35, maxLongitude + 0.001))).toBe(false);
  });

  it('refuses a value that is not a number', () => {
    expect(isInTunisia(at(Number.NaN, 10))).toBe(false);
    expect(isInTunisia(at(36.8, Number.POSITIVE_INFINITY))).toBe(false);
  });
});

describe('isInTunisia: the known limit of the rectangle', () => {
  // Written down on purpose: the rectangle is not the border. Tébessa is in Algeria but inside the
  // rectangle, so it is accepted. A real border polygon would refuse it.
  it('still accepts Tébessa (Algeria), which is inside the rectangle', () => {
    expect(isInTunisia(at(35.4042, 8.1242))).toBe(true);
  });
});

describe('outsideTunisiaResponse', () => {
  it('answers 400 with the code OUTSIDE_TUNISIA, in the error shape of the contract', async () => {
    const response = outsideTunisiaResponse();

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: { code: 'OUTSIDE_TUNISIA', message: 'This position is outside Tunisia.' },
    });
  });
});

describe('haversineKm', () => {
  it('is the same function from lib/geo and from the old lib/search path', () => {
    expect(searchHaversine).toBe(geoHaversine);
  });

  it('gives about 234 km between Tunis and Sfax, and 0 for the same point', () => {
    const tunis = at(36.8065, 10.1815);
    const sfax = at(34.7406, 10.7603);

    expect(geoHaversine(tunis, sfax)).toBeGreaterThan(225);
    expect(geoHaversine(tunis, sfax)).toBeLessThan(245);
    expect(geoHaversine(tunis, tunis)).toBe(0);
  });
});
