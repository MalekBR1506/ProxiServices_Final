import {
  DEFAULT_PRIOR_MEAN,
  rankProviders,
  type RankingOptions,
  type RankingReason,
} from './ranking';

// `best` is the order of ranking.ts: distance, rating, and the signals we have (M16).
export const SORTS = ['distance', 'rating', 'price', 'best'] as const;
export type SortKey = (typeof SORTS)[number];

// Fixed page size (there is no `limit` parameter).
export const PAGE_SIZE = 12;

export interface Rankable {
  id: string;
  ratingAvg: number;
  ratingCount: number;
  /** Lowest priceMin of the provider's services, null when no service has a priceMin. */
  lowestPriceMin: number | null;
  /** Distance in km from the searched point, null when there is no point. */
  distance: number | null;
}

type Compare = (a: Rankable, b: Rankable) => number;

const byId: Compare = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// Best rating first, then the most reviews, then id so the order never changes between calls.
const byRating: Compare = (a, b) =>
  b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount || byId(a, b);

// Smallest value first, missing values (null) last, and ties broken by rating.
const ascendingNullsLast =
  (value: (item: Rankable) => number | null): Compare =>
  (a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null && y === null) return byRating(a, b);
    if (x === null) return 1;
    if (y === null) return -1;
    return x - y || byRating(a, b);
  };

const comparators: Record<Exclude<SortKey, 'best'>, Compare> = {
  distance: ascendingNullsLast((item) => item.distance),
  rating: byRating,
  price: ascendingNullsLast((item) => item.lowestPriceMin),
};

// Without a sort: nearest first when a point is given, otherwise best rated first.
export function defaultSort(hasPoint: boolean): SortKey {
  return hasPoint ? 'distance' : 'rating';
}

export function sortProviders<T extends Rankable>(
  items: readonly T[],
  sort: SortKey,
  options: RankingOptions = {},
): T[] {
  if (sort === 'best') return rankBest(items, options);
  return [...items].sort(comparators[sort]);
}

// Best first by the score of ranking.ts; the same score, the same reasons, the same order every time.
export function rankBest<T extends Rankable>(
  items: readonly T[],
  options: RankingOptions = {},
): (T & { score: number; reasons: RankingReason[] })[] {
  return rankProviders(items, options);
}

// The average rating of the platform, weighted by the number of reviews: the prior of the Bayesian
// average. With fewer than MIN_REVIEWS_FOR_PRIOR reviews in the result the average says nothing (two
// providers would only compare with each other), so the default prior is used.
export const MIN_REVIEWS_FOR_PRIOR = 50;

export function platformPrior(items: readonly Rankable[]): number {
  const count = items.reduce((total, item) => total + item.ratingCount, 0);
  if (count < MIN_REVIEWS_FOR_PRIOR) return DEFAULT_PRIOR_MEAN;
  return items.reduce((total, item) => total + item.ratingAvg * item.ratingCount, 0) / count;
}

export function lowestPriceMin(services: readonly { priceMin: number | null }[]): number | null {
  const prices = services.flatMap((service) =>
    service.priceMin === null ? [] : [service.priceMin],
  );
  return prices.length > 0 ? Math.min(...prices) : null;
}

export function paginate<T>(items: readonly T[], page: number) {
  const start = (page - 1) * PAGE_SIZE;
  return {
    items: items.slice(start, start + PAGE_SIZE),
    page,
    total: items.length,
    hasMore: start + PAGE_SIZE < items.length,
  };
}
