import type { RatingCount } from '@/lib/providers';

export type RatingBar = { stars: number; count: number; fraction: number };

// The bars of the rating summary: one per star from 5 to 1, and for each the share (0 to 1) of all the
// reviews that gave it. The data comes from the API in any order; a star that is missing counts 0.
// Without any review every bar is empty (no division by zero, no made-up share).
export function ratingBars(breakdown: readonly RatingCount[]): RatingBar[] {
  const counts = new Map(breakdown.map(({ stars, count }) => [stars, Math.max(0, count)]));
  const total = [1, 2, 3, 4, 5].reduce((sum, stars) => sum + (counts.get(stars) ?? 0), 0);
  return [5, 4, 3, 2, 1].map((stars) => {
    const count = counts.get(stars) ?? 0;
    return { stars, count, fraction: total === 0 ? 0 : count / total };
  });
}
