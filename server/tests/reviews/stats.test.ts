import { describe, expect, it } from 'vitest';

import { roundRating } from '../../lib/review/stats';

describe('roundRating', () => {
  it('gives 0 when there is no review', () => {
    expect(roundRating(null)).toBe(0);
  });

  it('keeps a whole or short average as it is', () => {
    expect(roundRating(5)).toBe(5);
    expect(roundRating(4.5)).toBe(4.5);
    expect(roundRating(3.25)).toBe(3.25);
  });

  it('rounds to 2 decimals, like the seed', () => {
    expect(roundRating(13 / 3)).toBe(4.33);
    expect(roundRating(14 / 3)).toBe(4.67);
    expect(roundRating(4.999)).toBe(5);
    expect(roundRating(1.001)).toBe(1);
  });
});
