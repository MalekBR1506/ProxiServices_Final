import { describe, expect, it } from 'vitest';

import { createSampleBookings } from '../../prisma/data/sample-bookings';
import {
  bayesianAverage,
  DEFAULT_BADGE_BONUS,
  DEFAULT_PRIOR_MEAN,
  MAX_BADGE_BONUS,
  MAX_DISTANCE_KM,
  RANKING_WEIGHTS,
  rankProviders,
  scoreProvider,
  type RankingInput,
} from './ranking';

// So many reviews that the Bayesian average is the real average.
const MANY = 1e9;

const provider = (id: string, extra: Partial<RankingInput> = {}): RankingInput => ({
  id,
  ratingAvg: 4,
  ratingCount: 10,
  distance: 5,
  ...extra,
});

const order = (items: RankingInput[]) => rankProviders(items).map((item) => item.id);

describe('RANKING_WEIGHTS', () => {
  it('sum to 1, with distance 0.35, rating 0.40 and the rest 0.25', () => {
    const { distance, rating, ...rest } = RANKING_WEIGHTS;
    expect(distance).toBe(0.35);
    expect(rating).toBe(0.4);
    expect(Object.values(rest).reduce((a, b) => a + b, 0)).toBeCloseTo(0.25, 10);
    expect(distance + rating + Object.values(rest).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });
});

describe('scoreProvider', () => {
  it('is between 0 and 1', () => {
    const best = scoreProvider(
      provider('a', {
        ratingAvg: 5,
        ratingCount: MANY,
        distance: 0,
        responseMinutes: 0,
        availableToday: true,
        completionRate: 1,
      }),
    );
    const worst = scoreProvider(
      provider('b', {
        ratingAvg: 1,
        ratingCount: MANY,
        distance: 500,
        responseMinutes: 9999,
        availableToday: false,
        completionRate: 0,
      }),
    );
    expect(best.score).toBeCloseTo(1, 10);
    expect(worst.score).toBeCloseTo(0, 6);
  });

  it('puts the closer provider first at equal rating', () => {
    expect(order([provider('far', { distance: 12 }), provider('near', { distance: 2 })])).toEqual([
      'near',
      'far',
    ]);
  });

  it('puts the better rated provider first at equal distance', () => {
    expect(
      order([provider('low', { ratingAvg: 3.5 }), provider('high', { ratingAvg: 4.8 })]),
    ).toEqual(['high', 'low']);
  });

  it('counts a distance of MAX_DISTANCE_KM or more as 0', () => {
    expect(scoreProvider(provider('a', { distance: MAX_DISTANCE_KM })).score).toBe(
      scoreProvider(provider('a', { distance: 400 })).score,
    );
  });

  describe('missing optional values', () => {
    it('are left out and the other weights are scaled to sum to 1', () => {
      // Rating 5 only: the score is the rating part alone (1), not 0.4.
      expect(
        scoreProvider(provider('a', { ratingAvg: 5, ratingCount: MANY, distance: null })).score,
      ).toBeCloseTo(1, 6);
      // Distance 0 and rating 1 with nothing else: (0.35 * 1 + 0.4 * 0) / 0.75.
      expect(
        scoreProvider(provider('a', { ratingAvg: 1, ratingCount: MANY, distance: 0 })).score,
      ).toBeCloseTo(0.35 / 0.75, 5);
    });

    it('are not a bonus or a penalty: no data equals the same score from the known parts', () => {
      const without = scoreProvider(provider('a', { responseMinutes: null, availableToday: null }));
      const omitted = scoreProvider(provider('a'));
      expect(without.score).toBe(omitted.score);
    });

    it('do not hide a real signal: a known good signal beats a missing one', () => {
      const known = scoreProvider(provider('a', { completionRate: 1 }));
      const missing = scoreProvider(provider('a'));
      expect(known.score).toBeGreaterThan(missing.score);
    });
  });

  describe('reasons', () => {
    it('near: within 3 km', () => {
      expect(scoreProvider(provider('a', { distance: 3 })).reasons).toContain('near');
      expect(scoreProvider(provider('a', { distance: 3.1 })).reasons).not.toContain('near');
      expect(scoreProvider(provider('a', { distance: null })).reasons).not.toContain('near');
    });

    it('top_rated: 4.5 or more with at least 5 reviews', () => {
      expect(scoreProvider(provider('a', { ratingAvg: 4.5, ratingCount: 5 })).reasons).toContain(
        'top_rated',
      );
      expect(
        scoreProvider(provider('a', { ratingAvg: 4.9, ratingCount: 4 })).reasons,
      ).not.toContain('top_rated');
      expect(
        scoreProvider(provider('a', { ratingAvg: 4.4, ratingCount: 50 })).reasons,
      ).not.toContain('top_rated');
    });

    it('available_today: only when true', () => {
      expect(scoreProvider(provider('a', { availableToday: true })).reasons).toContain(
        'available_today',
      );
      expect(scoreProvider(provider('a', { availableToday: false })).reasons).toEqual([]);
      expect(scoreProvider(provider('a')).reasons).toEqual([]);
    });
  });
});

describe('rankProviders', () => {
  it('breaks ties by id', () => {
    expect(order([provider('c'), provider('a'), provider('b')])).toEqual(['a', 'b', 'c']);
  });

  it('gives the same order for any input order', () => {
    const items = [
      provider('a', { distance: 1, ratingAvg: 3 }),
      provider('b', { distance: 8, ratingAvg: 5 }),
      provider('c', { distance: 3, ratingAvg: 4 }),
      provider('d', { distance: 3, ratingAvg: 4 }),
    ];
    const expected = order(items);
    expect(order([...items].reverse())).toEqual(expected);
    expect(order([items[2], items[0], items[3], items[1]])).toEqual(expected);
  });

  it('does not change the list it is given, and keeps the extra fields', () => {
    const items = [
      { ...provider('b'), name: 'Beta' },
      { ...provider('a'), name: 'Alpha' },
    ];
    const ranked = rankProviders(items);
    expect(items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(ranked[0]).toMatchObject({ id: 'a', name: 'Alpha' });
    expect(ranked[0]).toHaveProperty('score');
  });
});

describe('bayesianAverage', () => {
  it('one 5-star review (4.17) ranks below 40 reviews at 4.8 (4.71)', () => {
    expect(bayesianAverage(5, 1)).toBeCloseTo(4.1667, 3);
    expect(bayesianAverage(4.8, 40)).toBeCloseTo(4.7111, 3);
    expect(
      order([
        provider('one', { ratingAvg: 5, ratingCount: 1 }),
        provider('many', { ratingAvg: 4.8, ratingCount: 40 }),
      ]),
    ).toEqual(['many', 'one']);
  });

  it('gives the prior mean to a provider with no review', () => {
    expect(bayesianAverage(0, 0)).toBe(DEFAULT_PRIOR_MEAN);
    expect(bayesianAverage(0, 0, 3.6)).toBe(3.6);
    // With no review the stored average (0) is ignored: the rating part is the prior's.
    const none = scoreProvider(provider('a', { ratingAvg: 0, ratingCount: 0, distance: null }));
    expect(none.score).toBeCloseTo((DEFAULT_PRIOR_MEAN - 1) / 4, 10);
  });

  it('stays between 1 and 5 for any rating from 1 to 5 and any number of reviews', () => {
    for (const avg of [1, 2.5, 4, 5]) {
      for (const count of [0, 1, 2, 5, 40, 10_000]) {
        const value = bayesianAverage(avg, count);
        expect(value).toBeGreaterThanOrEqual(1);
        expect(value).toBeLessThanOrEqual(5);
      }
    }
  });

  it('moves to the real average as reviews are added', () => {
    expect(bayesianAverage(5, 1000)).toBeGreaterThan(4.99);
    expect(bayesianAverage(5, 1)).toBeLessThan(bayesianAverage(5, 10));
  });

  it('uses the prior mean given as a parameter', () => {
    const strict = scoreProvider(provider('a', { ratingAvg: 0, ratingCount: 0 }), { priorMean: 2 });
    const kind = scoreProvider(provider('a', { ratingAvg: 0, ratingCount: 0 }), { priorMean: 4.5 });
    expect(kind.score).toBeGreaterThan(strict.score);
  });
});

describe('with the seed data', () => {
  // Ratings as the seed computes them: the average and the count of the reviews of each provider.
  function seedProviders(changes: Record<string, number> = {}): RankingInput[] {
    const ratings = new Map<string, number[]>();
    for (const booking of createSampleBookings(new Date('2026-12-01T10:00:00Z'))) {
      if (!booking.review) continue;
      const key = `provider-${booking.providerNumber ?? 'demo'}`;
      const rating = changes[booking.review.id] ?? booking.review.rating;
      ratings.set(key, [...(ratings.get(key) ?? []), rating]);
    }
    const reviewed = [...ratings.entries()].map(([id, list]) => ({
      id,
      ratingAvg: list.reduce((a, b) => a + b, 0) / list.length,
      ratingCount: list.length,
      distance: null,
    }));
    return [...reviewed, { id: 'provider-none', ratingAvg: 0, ratingCount: 0, distance: null }];
  }

  it('ranks the providers by their rating, and the prior does not drown it', () => {
    const ranked = order(seedProviders());
    // demo (5, 4, 5), then provider 2 (5), 14 (5), 5 (4) ... down to provider 9 (3).
    expect(ranked[0]).toBe('provider-demo');
    expect(ranked.indexOf('provider-2')).toBeLessThan(ranked.indexOf('provider-5'));
    expect(ranked.indexOf('provider-5')).toBeLessThan(ranked.indexOf('provider-9'));
    expect(ranked.indexOf('provider-none')).toBeLessThan(ranked.indexOf('provider-9'));
  });

  it('changes the ranking when a rating changes', () => {
    const before = order(seedProviders());
    // The 3-star review of provider 9 becomes 5 stars: provider 9 goes up.
    const after = order(seedProviders({ 'seed-review-11': 5 }));
    expect(after).not.toEqual(before);
    expect(after.indexOf('provider-9')).toBeLessThan(before.indexOf('provider-9'));
    expect(after.indexOf('provider-9')).toBeLessThan(after.indexOf('provider-5'));
  });
});

describe('the badge bonus hook', () => {
  const plain = { id: 'a', ratingAvg: 4.5, ratingCount: 10, distance: 5 };

  it('is off by default: a badge changes nothing', () => {
    expect(scoreProvider({ ...plain, badge: true }).score).toBe(scoreProvider(plain).score);
    expect(DEFAULT_BADGE_BONUS).toBe(0);
  });

  it('adds the bonus of the options to a provider with a badge only', () => {
    const base = scoreProvider(plain).score;

    expect(scoreProvider({ ...plain, badge: true }, { badgeBonus: 0.03 }).score).toBeCloseTo(
      base + 0.03,
      5,
    );
    expect(scoreProvider({ ...plain, badge: false }, { badgeBonus: 0.03 }).score).toBe(base);
    expect(scoreProvider({ ...plain, badge: null }, { badgeBonus: 0.03 }).score).toBe(base);
  });

  it('keeps the bonus small and the score at 1 at most', () => {
    const base = scoreProvider(plain).score;

    expect(scoreProvider({ ...plain, badge: true }, { badgeBonus: 5 }).score).toBeCloseTo(
      base + MAX_BADGE_BONUS,
      5,
    );
    expect(scoreProvider({ ...plain, badge: true }, { badgeBonus: -1 }).score).toBe(base);
    expect(scoreProvider({ ...plain, badge: true }, { badgeBonus: Number.NaN }).score).toBe(base);
    const perfect = { id: 'p', ratingAvg: 5, ratingCount: 1000, distance: 0 };
    expect(
      scoreProvider({ ...perfect, badge: true }, { badgeBonus: 0.05 }).score,
    ).toBeLessThanOrEqual(1);
  });

  it('lets a small bonus break a tie but not beat a much better provider', () => {
    const better = { id: 'b', ratingAvg: 4.9, ratingCount: 40, distance: 1 };
    const ranked = rankProviders([{ ...plain, badge: true }, better], { badgeBonus: 0.05 });

    expect(ranked.map(({ id }) => id)).toEqual(['b', 'a']);
  });
});
