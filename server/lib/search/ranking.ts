// Score of a provider for the "best match" order. A pure function: no database, no clock, no random,
// so the same providers always come out in the same order. Nothing calls it yet (the search API and
// the chatbot plug it in later).
//
// The score is between 0 and 1, the sum of weighted parts, each part between 0 and 1:
//   distance (closer is better), rating, response time, available today, completion rate.
// A part we have no value for (no position, no data yet) is left out and the weights of the other parts
// are scaled up to sum to 1 again: a missing value is neither a bonus nor a penalty.

export const RANKING_WEIGHTS = {
  distance: 0.35,
  rating: 0.4,
  // The "rest" (0.25) is split between the three optional signals.
  responseTime: 0.1,
  availableToday: 0.1,
  completionRate: 0.05,
} as const;

type Part = keyof typeof RANKING_WEIGHTS;

/** Farther than this (km) counts as 0: Greater Tunis is about 30 km across. */
export const MAX_DISTANCE_KM = 30;
/** Slower than this (minutes) to answer a request counts as 0. */
export const MAX_RESPONSE_MINUTES = 240;

/**
 * Bayesian average of the ratings: every provider starts with PRIOR_WEIGHT imaginary reviews at the
 * prior mean, so one 5-star review does not beat forty reviews at 4.8.
 * With the prior 4.0 and weight 5: 1 review at 5 = 4.17, 40 reviews at 4.8 = 4.71, no review = 4.0.
 */
export const PRIOR_WEIGHT = 5;
/** Average of the platform's ratings. A parameter: pass the real average when it is known. */
export const DEFAULT_PRIOR_MEAN = 4;

export interface RankingOptions {
  priorMean?: number;
}

export function bayesianAverage(
  ratingAvg: number,
  ratingCount: number,
  priorMean: number = DEFAULT_PRIOR_MEAN,
): number {
  return (PRIOR_WEIGHT * priorMean + ratingCount * ratingAvg) / (PRIOR_WEIGHT + ratingCount);
}

/** A provider this close (km) gets the reason "near". */
export const NEAR_KM = 3;

export const REASONS = ['near', 'top_rated', 'available_today'] as const;
export type RankingReason = (typeof REASONS)[number];

export interface RankingInput {
  id: string;
  ratingAvg: number;
  ratingCount: number;
  /** Distance in km from the searched point, null when there is no point. */
  distance: number | null;
  /** Typical minutes to answer a request. Optional: leave it out when unknown. */
  responseMinutes?: number | null;
  availableToday?: boolean | null;
  /** Share of accepted bookings that were completed, 0 to 1. */
  completionRate?: number | null;
}

export interface RankingScore {
  /** 0 to 1, rounded to 6 decimals. */
  score: number;
  reasons: RankingReason[];
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

// The rating used by the score: the Bayesian average, a value from 1 to 5.
function ratingValue(input: RankingInput, options: RankingOptions): number {
  return bayesianAverage(input.ratingAvg, input.ratingCount, options.priorMean);
}

// Each part as a value between 0 and 1, or null when it is unknown.
function parts(input: RankingInput, options: RankingOptions): Record<Part, number | null> {
  const known = <T>(value: T | null | undefined): value is T =>
    value !== null && value !== undefined;
  return {
    distance: known(input.distance) ? clamp01(1 - input.distance / MAX_DISTANCE_KM) : null,
    rating: clamp01((ratingValue(input, options) - 1) / 4),
    responseTime: known(input.responseMinutes)
      ? clamp01(1 - input.responseMinutes / MAX_RESPONSE_MINUTES)
      : null,
    availableToday: known(input.availableToday) ? (input.availableToday ? 1 : 0) : null,
    completionRate: known(input.completionRate) ? clamp01(input.completionRate) : null,
  };
}

export function scoreProvider(input: RankingInput, options: RankingOptions = {}): RankingScore {
  const values = parts(input, options);
  let weighted = 0;
  let weights = 0;
  for (const part of Object.keys(RANKING_WEIGHTS) as Part[]) {
    const value = values[part];
    if (value === null) continue;
    weighted += RANKING_WEIGHTS[part] * value;
    weights += RANKING_WEIGHTS[part];
  }

  const reasons: RankingReason[] = [];
  if (input.distance !== null && input.distance <= NEAR_KM) reasons.push('near');
  if (input.ratingAvg >= 4.5 && input.ratingCount >= 5) reasons.push('top_rated');
  if (input.availableToday === true) reasons.push('available_today');

  // The rating is always known, so `weights` is never 0.
  return { score: Math.round((weighted / weights) * 1e6) / 1e6, reasons };
}

// Best first. Equal scores are ordered by id so the order never changes between calls.
export function rankProviders<T extends RankingInput>(
  items: readonly T[],
  options: RankingOptions = {},
): (T & RankingScore)[] {
  return items
    .map((item) => ({ ...item, ...scoreProvider(item, options) }))
    .sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
