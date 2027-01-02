import { describe, expect, it } from 'vitest';

import { AVERAGE_SPEED_KMH, estimateMinutes } from '@/lib/booking/eta';

// Ben Arous and Tunis centre are about 12 km apart in a straight line.
const BEN_AROUS = { latitude: 36.7531, longitude: 10.2189 };
const TUNIS = { latitude: 36.8065, longitude: 10.1815 };

describe('estimateMinutes', () => {
  it('is the straight-line distance at the average speed, rounded up', () => {
    const minutes = estimateMinutes(BEN_AROUS, TUNIS);

    // About 7 km at 25 km/h is a little over 16 minutes.
    expect(AVERAGE_SPEED_KMH).toBe(25);
    expect(minutes).toBeGreaterThanOrEqual(15);
    expect(minutes).toBeLessThanOrEqual(20);
    expect(Number.isInteger(minutes)).toBe(true);
  });

  it('never gives less than one minute, even at the same point', () => {
    expect(estimateMinutes(TUNIS, TUNIS)).toBe(1);
  });

  it('is the same in both directions', () => {
    expect(estimateMinutes(BEN_AROUS, TUNIS)).toBe(estimateMinutes(TUNIS, BEN_AROUS));
  });
});
