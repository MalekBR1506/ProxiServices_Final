import { describe, expect, it } from 'vitest';

import {
  isSuspended,
  later,
  warningSteps,
  windowEnd,
  windowStart,
} from '@/lib/admin/warning-rules';

const now = new Date('2027-03-15T10:00:00.000Z');
const base = { role: 'PROVIDER', severity: 'NORMAL', inWindow: 1, noShows: 0, now } as const;

describe('the window of 3 months', () => {
  it('starts 3 months before now and ends 3 months after', () => {
    expect(windowStart(now).toISOString()).toBe('2026-12-15T10:00:00.000Z');
    expect(windowEnd(now).toISOString()).toBe('2027-06-15T10:00:00.000Z');
  });
});

describe('warningSteps', () => {
  it('does nothing more than warn at the 1st warning', () => {
    expect(warningSteps(base)).toEqual({
      suspendedIndefinitely: false,
      suspendedUntil: null,
      rankingPenaltyUntil: null,
      confirmEachBooking: false,
    });
  });

  it('puts a provider down in the ranking for 3 months at the 2nd warning', () => {
    const steps = warningSteps({ ...base, inWindow: 2 });
    expect(steps.rankingPenaltyUntil).toEqual(windowEnd(now));
    expect(steps.suspendedUntil).toBeNull();
  });

  it('has no ranking step for a client at the 2nd warning', () => {
    expect(warningSteps({ ...base, role: 'CLIENT', inWindow: 2 }).rankingPenaltyUntil).toBeNull();
  });

  it('suspends for 7 days at the 3rd warning in 3 months, and after', () => {
    for (const inWindow of [3, 4, 9]) {
      const steps = warningSteps({ ...base, inWindow });
      expect(steps.suspendedUntil?.toISOString()).toBe('2027-03-22T10:00:00.000Z');
      expect(steps.suspendedIndefinitely).toBe(false);
    }
  });

  it('suspends until an admin lifts it for a serious warning, even the first', () => {
    const steps = warningSteps({ ...base, severity: 'SERIOUS', inWindow: 1 });
    expect(steps.suspendedIndefinitely).toBe(true);
    expect(steps.suspendedUntil).toBeNull();
  });

  it('asks a client with 3 no-shows to confirm each booking, and nobody else', () => {
    expect(warningSteps({ ...base, role: 'CLIENT', noShows: 2 }).confirmEachBooking).toBe(false);
    expect(warningSteps({ ...base, role: 'CLIENT', noShows: 3 }).confirmEachBooking).toBe(true);
    expect(warningSteps({ ...base, role: 'PROVIDER', noShows: 3 }).confirmEachBooking).toBe(false);
  });
});

describe('isSuspended', () => {
  const past = new Date('2027-03-01T00:00:00.000Z');
  const future = new Date('2027-04-01T00:00:00.000Z');

  it('is true for an indefinite suspension and for an end in the future', () => {
    expect(isSuspended({ suspendedUntil: null, suspendedIndefinitely: true }, now)).toBe(true);
    expect(isSuspended({ suspendedUntil: future, suspendedIndefinitely: false }, now)).toBe(true);
  });

  it('is false when there is none, or when the 7 days are over', () => {
    expect(isSuspended({ suspendedUntil: null, suspendedIndefinitely: false }, now)).toBe(false);
    expect(isSuspended({ suspendedUntil: past, suspendedIndefinitely: false }, now)).toBe(false);
  });
});

describe('later', () => {
  it('keeps the longer of two dates and ignores null', () => {
    const a = new Date('2027-04-01T00:00:00.000Z');
    const b = new Date('2027-05-01T00:00:00.000Z');
    expect(later(a, b)).toBe(b);
    expect(later(b, a)).toBe(b);
    expect(later(null, a)).toBe(a);
    expect(later(a, null)).toBe(a);
    expect(later(null, null)).toBeNull();
  });
});
