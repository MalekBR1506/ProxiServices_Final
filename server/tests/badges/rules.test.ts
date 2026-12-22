import { describe, expect, it } from 'vitest';

import {
  acceptanceRate,
  answeredAt,
  clientBadges,
  hasHelpfulReviews,
  isFastReply,
  isLastMinute,
  isLoyal,
  isNewProvider,
  isReliable,
  isReliableClient,
  isTopRated,
  isVerified,
  jobsBadge,
  medianAnswerMinutes,
  providerBadges,
  signUpYear,
  type ClientFacts,
  type ProviderFacts,
  type RequestRow,
} from '@/lib/badges/rules';

// One rule per block: what earns the badge and what does not. The exact boundaries (94 % / 95 %,
// 9 / 10 reviews, day 89 / day 91) and the loss of a badge are in boundaries.test.ts.

const NOW = new Date('2026-12-22T12:00:00Z');
const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

const ago = (ms: number) => new Date(NOW.getTime() - ms);

// A request sent `daysAgo` days ago and answered `minutes` later.
function accepted(minutes: number, daysAgo = 1): RequestRow {
  const createdAt = ago(daysAgo * DAY);
  return {
    createdAt,
    status: 'COMPLETED',
    acceptedAt: new Date(createdAt.getTime() + minutes * MINUTE),
    updatedAt: NOW,
  };
}

function declined(minutes: number, daysAgo = 1): RequestRow {
  const createdAt = ago(daysAgo * DAY);
  return {
    createdAt,
    status: 'DECLINED',
    acceptedAt: null,
    updatedAt: new Date(createdAt.getTime() + minutes * MINUTE),
  };
}

function pending(daysAgo = 1): RequestRow {
  const createdAt = ago(daysAgo * DAY);
  return { createdAt, status: 'PENDING', acceptedAt: null, updatedAt: createdAt };
}

const times = (count: number, make: () => RequestRow) => Array.from({ length: count }, make);

describe('answeredAt', () => {
  it('is acceptedAt for an accepted request, even when the client cancelled it after', () => {
    const row = { ...accepted(12), status: 'CANCELLED' as const };
    expect(answeredAt(row)).toEqual(row.acceptedAt);
  });

  it('is updatedAt for a declined request', () => {
    const row = declined(7);
    expect(answeredAt(row)).toEqual(row.updatedAt);
  });

  it('is null for a request nobody answered (pending, or cancelled before the answer)', () => {
    expect(answeredAt(pending())).toBeNull();
    expect(answeredAt({ ...pending(), status: 'CANCELLED', updatedAt: NOW })).toBeNull();
  });
});

describe('Répond vite (FAST_REPLY)', () => {
  it('is earned with a median answer under 30 minutes', () => {
    const rows = [accepted(5), accepted(10), accepted(15), declined(20), accepted(90)];
    expect(medianAnswerMinutes(rows, NOW)).toBe(15);
    expect(isFastReply(rows, NOW)).toBe(true);
  });

  it('is not earned with a slow median', () => {
    const rows = [accepted(40), accepted(45), accepted(50), accepted(10), accepted(5)];
    expect(isFastReply(rows, NOW)).toBe(false);
  });

  it('needs 5 answered requests: the pending ones do not count', () => {
    const rows = [...times(4, () => accepted(1)), pending(), pending()];
    expect(medianAnswerMinutes(rows, NOW)).toBeNull();
    expect(isFastReply(rows, NOW)).toBe(false);
  });

  it('takes the mean of the two middle values for an even count', () => {
    const rows = [
      accepted(10),
      accepted(20),
      accepted(30),
      accepted(40),
      accepted(50),
      accepted(60),
    ];
    expect(medianAnswerMinutes(rows, NOW)).toBe(35);
  });
});

describe('Fiable (RELIABLE)', () => {
  it('is earned when every answered request was accepted', () => {
    expect(
      isReliable(
        times(5, () => accepted(10)),
        NOW,
      ),
    ).toBe(true);
  });

  it('is not earned with one decline out of 5 (80 %)', () => {
    const rows = [...times(4, () => accepted(10)), declined(10)];
    expect(acceptanceRate(rows, NOW)).toBe(80);
    expect(isReliable(rows, NOW)).toBe(false);
  });

  it('does not count a request the client cancelled before an answer against the provider', () => {
    const cancelled: RequestRow = { ...pending(), status: 'CANCELLED', updatedAt: NOW };
    const rows = [...times(5, () => accepted(10)), cancelled, cancelled];
    expect(acceptanceRate(rows, NOW)).toBe(100);
    expect(isReliable(rows, NOW)).toBe(true);
  });

  it('has no rate below 5 answered requests, never 0 %', () => {
    const rows = times(4, () => declined(10));
    expect(acceptanceRate(rows, NOW)).toBeNull();
    expect(isReliable(rows, NOW)).toBe(false);
  });
});

describe('Top noté (TOP_RATED)', () => {
  it('needs a rating of 4.8 and 10 reviews', () => {
    expect(isTopRated(4.9, 12)).toBe(true);
    expect(isTopRated(4.7, 50)).toBe(false);
    expect(isTopRated(5, 3)).toBe(false);
  });
});

describe('50 travaux / 100 travaux', () => {
  it('shows only the highest step', () => {
    expect(jobsBadge(12)).toBeNull();
    expect(jobsBadge(64)).toBe('JOBS_50');
    expect(jobsBadge(230)).toBe('JOBS_100');
  });
});

describe('Vérifié (VERIFIED)', () => {
  it('follows the APPROVED status set by an admin', () => {
    expect(isVerified('APPROVED')).toBe(true);
    expect(isVerified('PENDING')).toBe(false);
    expect(isVerified('SUSPENDED')).toBe(false);
  });
});

describe('Nouveau (NEW)', () => {
  it('is fewer than 5 requests ever', () => {
    expect(isNewProvider(0)).toBe(true);
    expect(isNewProvider(3)).toBe(true);
    expect(isNewProvider(12)).toBe(false);
  });
});

describe('providerBadges', () => {
  const facts: ProviderFacts = {
    status: 'APPROVED',
    ratingAvg: 4.9,
    ratingCount: 40,
    totalRequests: 130,
    completedJobs: 112,
    recentRequests: times(8, () => accepted(4)),
  };

  it('gives every earned badge, in a fixed order', () => {
    expect(providerBadges(facts, NOW).map((badge) => badge.id)).toEqual([
      'VERIFIED',
      'TOP_RATED',
      'FAST_REPLY',
      'RELIABLE',
      'JOBS_100',
    ]);
  });

  it('gives only "Vérifié" and "Nouveau" to a new approved provider', () => {
    const fresh: ProviderFacts = {
      status: 'APPROVED',
      ratingAvg: 0,
      ratingCount: 0,
      totalRequests: 1,
      completedJobs: 0,
      recentRequests: [pending()],
    };
    expect(providerBadges(fresh, NOW)).toEqual([{ id: 'VERIFIED' }, { id: 'NEW' }]);
  });
});

describe('Client fiable (RELIABLE_CLIENT)', () => {
  const base = { completedBookings: 3, cancellations: [], noShowReports: [] };

  it('is earned with finished bookings and nothing against the client', () => {
    expect(isReliableClient(base, NOW)).toBe(true);
  });

  it('needs at least one finished booking', () => {
    expect(isReliableClient({ ...base, completedBookings: 0 }, NOW)).toBe(false);
  });

  it('is lost by a last-minute cancellation', () => {
    // Cancelled now for a booking in 2 hours: last minute. Cancelled 26 hours ahead: not.
    expect(isLastMinute({ scheduledAt: ago(-2 * 60 * MINUTE), cancelledAt: NOW })).toBe(true);
    const ahead = { scheduledAt: ago(-2 * 60 * MINUTE), cancelledAt: ago(DAY) };
    expect(isReliableClient({ ...base, cancellations: [ahead] }, NOW)).toBe(true);
    const lastMinute = { scheduledAt: ago(DAY - 3 * 60 * MINUTE), cancelledAt: ago(DAY) };
    expect(isReliableClient({ ...base, cancellations: [lastMinute] }, NOW)).toBe(false);
  });

  it('is kept after a cancellation made two days ahead', () => {
    const early = { scheduledAt: ago(3 * DAY), cancelledAt: ago(5 * DAY) };
    expect(isLastMinute(early)).toBe(false);
    expect(isReliableClient({ ...base, cancellations: [early] }, NOW)).toBe(true);
  });

  it('is lost by a no-show report', () => {
    expect(isReliableClient({ ...base, noShowReports: [ago(10 * DAY)] }, NOW)).toBe(false);
  });
});

describe('Avis utiles, Fidèle, Membre depuis', () => {
  it('Avis utiles needs 10 reviews written', () => {
    expect(hasHelpfulReviews(3)).toBe(false);
    expect(hasHelpfulReviews(14)).toBe(true);
  });

  it('Fidèle needs 5 finished bookings with the same provider', () => {
    expect(isLoyal(2)).toBe(false);
    expect(isLoyal(7)).toBe(true);
  });

  it('Membre depuis is the year of sign-up in Tunis', () => {
    expect(signUpYear(new Date('2026-03-04T10:00:00Z'))).toBe(2026);
    // 31 December 2025 at 23:30 UTC is already 1 January 2026 at 00:30 in Tunis.
    expect(signUpYear(new Date('2025-12-31T23:30:00Z'))).toBe(2026);
  });
});

describe('clientBadges', () => {
  it('always has "Membre depuis", after the other earned badges', () => {
    const facts: ClientFacts = {
      createdAt: new Date('2026-01-15T09:00:00Z'),
      reviewsWritten: 11,
      completedBookings: 9,
      mostWithOneProvider: 6,
      cancellations: [],
      noShowReports: [],
    };
    expect(clientBadges(facts, NOW)).toEqual([
      { id: 'RELIABLE_CLIENT' },
      { id: 'HELPFUL_REVIEWS' },
      { id: 'LOYAL' },
      { id: 'MEMBER_SINCE', year: 2026 },
    ]);
  });
});
