import { ESTIMATE_OVERRUN_PERCENT } from '@/lib/validation/booking';

// The rules of the estimated price (M35), without a database.

export type EstimateAmounts = { minMillimes: number; maxMillimes: number | null };

// The most the final price can be without a reason: 20 % above the top of the estimate (or above the
// price, when the estimate is one price). Whole millimes, rounded down.
export function overrunLimit(estimate: EstimateAmounts): number {
  const top = estimate.maxMillimes ?? estimate.minMillimes;
  return Math.floor((top * (100 + ESTIMATE_OVERRUN_PERCENT)) / 100);
}

// Must the provider explain the final price? Only when there is an estimate and the price is above the limit.
export function needsOverrunReason(
  finalPriceMillimes: number,
  estimate: EstimateAmounts | null,
): boolean {
  return estimate !== null && finalPriceMillimes > overrunLimit(estimate);
}
