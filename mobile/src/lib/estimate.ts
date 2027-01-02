import { MAX_FINAL_PRICE_MILLIMES, parseFinalPrice, type FinalPriceError } from '@/lib/final-price';

// The estimated price of a booking (M35; docs/api-contract.md, "Change the status" and "Answer the
// estimated price"). Pure rules here, no React, tested in __tests__/estimate.test.ts. The texts are in
// the dictionaries (group "estimate").
//
// Prices are in millimes (1 DT = 1000 millimes), like the final price: the helpers of final-price.ts
// read and write them.

export type EstimateStatus = 'PENDING' | 'CONFIRMED' | 'REFUSED';

// The `estimate` of the booking object. `maxMillimes` is null for one price.
export type Estimate = {
  minMillimes: number;
  maxMillimes: number | null;
  status: EstimateStatus;
  note: string | null;
  decidedAt: string | null;
};

export const ESTIMATE_NOTE_MAX = 200;
export const FINAL_PRICE_REASON_MAX = 200;
// A final price more than 20 % above the top of the estimate needs a reason (the same rule as the server).
export const OVERRUN_PERCENT = 20;

export type EstimateMode = 'single' | 'range';

export type EstimateError = FinalPriceError | 'rangeOrder';

export type EstimateForm = {
  mode: EstimateMode;
  // What the provider typed, in dinars.
  min: string;
  max: string;
  note: string;
};

// What goes in the status call, as `estimate`.
export type EstimateInput = { minMillimes: number; maxMillimes?: number; note?: string };

export type EstimateResult =
  { ok: true; estimate: EstimateInput } | { ok: false; field: 'min' | 'max'; error: EstimateError };

// Reads the form. One price: only `min`. A range: both fields, the top at least the bottom (the same
// price twice is allowed and stays a range; the card shows it as one price).
export function parseEstimate(form: EstimateForm): EstimateResult {
  const min = parseFinalPrice(form.min);
  if (!min.ok) return { ok: false, field: 'min', error: min.error };

  const note = form.note.trim();
  const withNote = (estimate: EstimateInput): EstimateInput =>
    note === '' ? estimate : { ...estimate, note: note.slice(0, ESTIMATE_NOTE_MAX) };

  if (form.mode === 'single')
    return { ok: true, estimate: withNote({ minMillimes: min.millimes }) };

  const max = parseFinalPrice(form.max);
  if (!max.ok) return { ok: false, field: 'max', error: max.error };
  if (max.millimes < min.millimes) return { ok: false, field: 'max', error: 'rangeOrder' };
  return {
    ok: true,
    estimate: withNote({ minMillimes: min.millimes, maxMillimes: max.millimes }),
  };
}

// The body of PATCH /api/bookings/{id}/status to accept a booking with an estimate.
export function acceptBody(estimate: EstimateInput): {
  status: 'ACCEPTED';
  estimate: EstimateInput;
} {
  return { status: 'ACCEPTED', estimate };
}

// PATCH /api/bookings/{id}/estimate
export function estimatePath(bookingId: string): string {
  return `/api/bookings/${encodeURIComponent(bookingId)}/estimate`;
}

export type EstimateDecision = 'CONFIRMED' | 'REFUSED';

export function decisionBody(decision: EstimateDecision): { decision: EstimateDecision } {
  return { decision };
}

// The top of the estimate: the end of the range, or the price.
export function estimateTop(estimate: Pick<Estimate, 'minMillimes' | 'maxMillimes'>): number {
  return estimate.maxMillimes ?? estimate.minMillimes;
}

// The most the final price can be without a reason (whole millimes, rounded down), like the server.
export function overrunLimit(estimate: Pick<Estimate, 'minMillimes' | 'maxMillimes'>): number {
  return Math.floor((estimateTop(estimate) * (100 + OVERRUN_PERCENT)) / 100);
}

export function needsOverrunReason(
  finalPriceMillimes: number,
  estimate: Pick<Estimate, 'minMillimes' | 'maxMillimes'> | null | undefined,
): boolean {
  return !!estimate && finalPriceMillimes > overrunLimit(estimate);
}

// The estimate as amounts in dinars, for formatPriceRange (45, 80 -> "45 – 80 DT").
export function estimateAmounts(estimate: Pick<Estimate, 'minMillimes' | 'maxMillimes'>): {
  min: number;
  max: number;
} {
  return { min: estimate.minMillimes / 1000, max: estimateTop(estimate) / 1000 };
}

// Can the provider start the job? A booking without an estimate (accepted before M35) can.
export function estimateAllowsStart(
  estimate: Pick<Estimate, 'status'> | null | undefined,
): boolean {
  return !estimate || estimate.status === 'CONFIRMED';
}

export const MAX_ESTIMATE_MILLIMES = MAX_FINAL_PRICE_MILLIMES;

// The body of the status call that completes a job: the price, and the reason when there is one.
export function completeBody(
  finalPriceMillimes: number,
  reason?: string,
): { status: 'COMPLETED'; finalPriceMillimes: number; finalPriceReason?: string } {
  const text = reason?.trim() ?? '';
  return text === ''
    ? { status: 'COMPLETED', finalPriceMillimes }
    : {
        status: 'COMPLETED',
        finalPriceMillimes,
        finalPriceReason: text.slice(0, FINAL_PRICE_REASON_MAX),
      };
}
