import { describe, expect, it } from 'vitest';

import { haversineKm } from './distance';

// Centres of the delegations "Tunis" and "Ben Arous" (server/prisma/data/delegations.ts).
const tunis = { latitude: 36.8002, longitude: 10.1858 };
const benArous = { latitude: 36.7517, longitude: 10.2245 };

describe('haversineKm', () => {
  it('returns 0 for the same point', () => {
    expect(haversineKm(tunis, tunis)).toBe(0);
  });

  it('is symmetric', () => {
    expect(haversineKm(tunis, benArous)).toBeCloseTo(haversineKm(benArous, tunis), 10);
  });

  it('puts Tunis and Ben Arous about 7 km apart', () => {
    const distance = haversineKm(tunis, benArous);
    expect(distance).toBeGreaterThan(6);
    expect(distance).toBeLessThan(8);
  });

  it('measures a known longer distance: Paris to London is about 343 km', () => {
    const paris = { latitude: 48.8566, longitude: 2.3522 };
    const london = { latitude: 51.5074, longitude: -0.1278 };
    const distance = haversineKm(paris, london);
    expect(distance).toBeGreaterThan(342);
    expect(distance).toBeLessThan(345);
  });

  it('measures one degree of latitude as about 111 km', () => {
    const distance = haversineKm({ latitude: 36, longitude: 10 }, { latitude: 37, longitude: 10 });
    expect(distance).toBeCloseTo(111.19, 1);
  });
});
