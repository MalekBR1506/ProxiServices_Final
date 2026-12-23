import { describe, expect, it } from 'vitest';

import { needsOverrunReason, overrunLimit } from '@/lib/booking/estimate-rules';
import {
  decideEstimateSchema,
  estimateSchema,
  updateBookingStatusSchema,
} from '@/lib/validation/booking';

// The rules of the estimated price (M35) without a database.

describe('overrunLimit and needsOverrunReason', () => {
  it('is 20 % above the top of a range', () => {
    expect(overrunLimit({ minMillimes: 80_000, maxMillimes: 100_000 })).toBe(120_000);
  });

  it('is 20 % above the price when the estimate is one price', () => {
    expect(overrunLimit({ minMillimes: 50_000, maxMillimes: null })).toBe(60_000);
  });

  it('wants a reason only above the limit: the limit itself is fine', () => {
    const estimate = { minMillimes: 80_000, maxMillimes: 100_000 };
    expect(needsOverrunReason(120_000, estimate)).toBe(false);
    expect(needsOverrunReason(120_001, estimate)).toBe(true);
    expect(needsOverrunReason(40_000, estimate)).toBe(false);
  });

  it('wants no reason when there is no estimate', () => {
    expect(needsOverrunReason(9_999_000, null)).toBe(false);
  });
});

describe('estimateSchema', () => {
  it('accepts one price, a range, and a note', () => {
    expect(estimateSchema.safeParse({ minMillimes: 80_000 }).success).toBe(true);
    expect(
      estimateSchema.safeParse({
        minMillimes: 80_000,
        maxMillimes: 80_000,
        note: ' Pièces en plus ',
      }).data,
    ).toEqual({ minMillimes: 80_000, maxMillimes: 80_000, note: 'Pièces en plus' });
  });

  it.each([0, -5, 1.5, 100_000_001, '80'])('refuses the price %s', (value) => {
    expect(estimateSchema.safeParse({ minMillimes: value }).success).toBe(false);
  });

  it('refuses a top below the bottom', () => {
    const result = estimateSchema.safeParse({ minMillimes: 90_000, maxMillimes: 80_000 });
    expect(result.success).toBe(false);
  });

  it('refuses a note of more than 200 characters, and an unknown field', () => {
    expect(estimateSchema.safeParse({ minMillimes: 1, note: 'x'.repeat(201) }).success).toBe(false);
    expect(estimateSchema.safeParse({ minMillimes: 1, note: 'x'.repeat(200) }).success).toBe(true);
    expect(estimateSchema.safeParse({ minMillimes: 1, extra: true }).success).toBe(false);
  });

  it('treats an empty note as no note', () => {
    expect(estimateSchema.safeParse({ minMillimes: 1, note: '  ' }).data?.note).toBeUndefined();
  });
});

describe('updateBookingStatusSchema with the estimate', () => {
  const estimate = { minMillimes: 80_000 };

  it('takes the estimate with ACCEPTED only', () => {
    expect(updateBookingStatusSchema.safeParse({ status: 'ACCEPTED', estimate }).success).toBe(
      true,
    );
    expect(updateBookingStatusSchema.safeParse({ status: 'DECLINED', estimate }).success).toBe(
      false,
    );
  });

  it('takes the reason of the final price with COMPLETED only', () => {
    const body = { finalPriceMillimes: 90_000, finalPriceReason: 'Pièce changée' };
    expect(updateBookingStatusSchema.safeParse({ status: 'COMPLETED', ...body }).success).toBe(
      true,
    );
    expect(updateBookingStatusSchema.safeParse({ status: 'IN_PROGRESS', ...body }).success).toBe(
      false,
    );
  });

  it('refuses a reason of more than 200 characters', () => {
    const body = { status: 'COMPLETED', finalPriceMillimes: 1, finalPriceReason: 'x'.repeat(201) };
    expect(updateBookingStatusSchema.safeParse(body).success).toBe(false);
  });
});

describe('decideEstimateSchema', () => {
  it('takes CONFIRMED or REFUSED and nothing else', () => {
    expect(decideEstimateSchema.safeParse({ decision: 'CONFIRMED' }).success).toBe(true);
    expect(decideEstimateSchema.safeParse({ decision: 'REFUSED' }).success).toBe(true);
    expect(decideEstimateSchema.safeParse({ decision: 'PENDING' }).success).toBe(false);
    expect(decideEstimateSchema.safeParse({}).success).toBe(false);
    expect(decideEstimateSchema.safeParse({ decision: 'REFUSED', x: 1 }).success).toBe(false);
  });
});
