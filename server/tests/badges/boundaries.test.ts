import { describe, expect, it } from 'vitest';

import {
  acceptanceRate,
  clientBadges,
  hasHelpfulReviews,
  inWindow,
  isFastReply,
  isLastMinute,
  isLoyal,
  isNewProvider,
  isReliable,
  isReliableClient,
  isTopRated,
  jobsBadge,
  medianAnswerMinutes,
  providerBadges,
  signUpYear,
  type ClientFacts,
  type ProviderFacts,
  type RequestRow,
} from '@/lib/badges/rules';

// Every rule exactly on its boundary (one step under, the boundary itself), the 90-day window
// (day 89 counts, day 91 does not), and the loss of a badge when its rule is no longer true.

const NOW = new Date('2026-12-22T12:00:00Z');
const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const ago = (ms: number) => new Date(NOW.getTime() - ms);
const ids = (badges: { id: string }[]) => badges.map((badge) => badge.id);

function accepted(minutes: number, daysAgo = 1): RequestRow {
  const createdAt = ago(daysAgo * DAY);
  return {
    createdAt,
    status: 'COMPLETED',
    acceptedAt: new Date(createdAt.getTime() + minutes * MINUTE),
    updatedAt: NOW,
  };
}

function declined(minutes = 10, daysAgo = 1): RequestRow {
  const createdAt = ago(daysAgo * DAY);
  return {
    createdAt,
    status: 'DECLINED',
    acceptedAt: null,
    updatedAt: new Date(createdAt.getTime() + minutes * MINUTE),
  };
}

const times = (count: number, make: () => RequestRow) => Array.from({ length: count }, make);

describe('the 90-day window', () => {
  it('counts day 89 and the exact start, not day 91', () => {
    expect(inWindow(ago(89 * DAY), NOW)).toBe(true);
    expect(inWindow(ago(90 * DAY), NOW)).toBe(true);
    expect(inWindow(ago(90 * DAY + 1), NOW)).toBe(false);
    expect(inWindow(ago(91 * DAY), NOW)).toBe(false);
  });

  it('Fiable: a decline of day 89 counts, the same decline on day 91 does not', () => {
    const base = times(19, () => accepted(10));
    // 19 of 21 = 90 %: no badge. On day 91 the two declines are out: 19 of 19.
    expect(isReliable([...base, declined(10, 89), declined(10, 89)], NOW)).toBe(false);
    expect(isReliable([...base, declined(10, 91), declined(10, 91)], NOW)).toBe(true);
  });

  it('Répond vite: slow answers of day 89 count, the same ones on day 91 do not', () => {
    const fast = times(5, () => accepted(5));
    const slow = (daysAgo: number) => times(6, () => accepted(120, daysAgo));
    expect(isFastReply([...fast, ...slow(89)], NOW)).toBe(false);
    expect(isFastReply([...fast, ...slow(91)], NOW)).toBe(true);
  });

  it('Client fiable: a last-minute cancellation of day 89 counts, day 91 does not', () => {
    const lastMinute = (daysAgo: number) => ({
      scheduledAt: ago(daysAgo * DAY - HOUR),
      cancelledAt: ago(daysAgo * DAY),
    });
    const base = { completedBookings: 1, noShowReports: [] };
    expect(isReliableClient({ ...base, cancellations: [lastMinute(89)] }, NOW)).toBe(false);
    expect(isReliableClient({ ...base, cancellations: [lastMinute(91)] }, NOW)).toBe(true);
  });

  it('Client fiable: a no-show report of day 89 counts, day 91 does not', () => {
    const base = { completedBookings: 1, cancellations: [] };
    expect(isReliableClient({ ...base, noShowReports: [ago(89 * DAY)] }, NOW)).toBe(false);
    expect(isReliableClient({ ...base, noShowReports: [ago(91 * DAY)] }, NOW)).toBe(true);
  });
});

describe('Fiable: 94 % vs 95 %', () => {
  it('94 accepted of 100 answered (94 %) has no badge', () => {
    const rows = [...times(94, () => accepted(10)), ...times(6, () => declined())];
    expect(acceptanceRate(rows, NOW)).toBe(94);
    expect(isReliable(rows, NOW)).toBe(false);
  });

  it('95 accepted of 100 answered (95 %) has the badge', () => {
    const rows = [...times(95, () => accepted(10)), ...times(5, () => declined())];
    expect(acceptanceRate(rows, NOW)).toBe(95);
    expect(isReliable(rows, NOW)).toBe(true);
  });

  it('18 of 19 (94.7 %) has no badge and shows 94, not a rounded 95', () => {
    const rows = [...times(18, () => accepted(10)), declined()];
    expect(acceptanceRate(rows, NOW)).toBe(94);
    expect(isReliable(rows, NOW)).toBe(false);
  });

  it('19 of 20 (exactly 95 %) has the badge', () => {
    expect(isReliable([...times(19, () => accepted(10)), declined()], NOW)).toBe(true);
  });
});

describe('a cancellation never counts against the provider', () => {
  it('only the client cancels: an accepted request the client cancelled stays accepted', () => {
    const cancelledByClient = times(5, () => ({ ...accepted(10), status: 'CANCELLED' as const }));
    expect(acceptanceRate(cancelledByClient, NOW)).toBe(100);
    expect(isReliable(cancelledByClient, NOW)).toBe(true);
  });
});

describe('fewer than 5 answered requests: no percentage, never 0 %', () => {
  it('4 answered requests, all declined: null, not 0', () => {
    const rows = times(4, () => declined());
    expect(acceptanceRate(rows, NOW)).toBeNull();
    expect(medianAnswerMinutes(rows, NOW)).toBeNull();
    expect(isReliable(rows, NOW)).toBe(false);
    expect(isFastReply(rows, NOW)).toBe(false);
  });

  it('5 answered requests: a percentage, which can then be 0', () => {
    const rows = times(5, () => declined());
    expect(acceptanceRate(rows, NOW)).toBe(0);
  });

  it('4 fast acceptances are not enough for Fiable or Répond vite, 5 are', () => {
    expect(
      isReliable(
        times(4, () => accepted(1)),
        NOW,
      ),
    ).toBe(false);
    expect(
      isFastReply(
        times(4, () => accepted(1)),
        NOW,
      ),
    ).toBe(false);
    expect(
      isReliable(
        times(5, () => accepted(1)),
        NOW,
      ),
    ).toBe(true);
    expect(
      isFastReply(
        times(5, () => accepted(1)),
        NOW,
      ),
    ).toBe(true);
  });
});

describe('Répond vite: under 30 minutes', () => {
  it('a median of 29 minutes 59 seconds has the badge', () => {
    expect(
      isFastReply(
        times(5, () => accepted(29 + 59 / 60)),
        NOW,
      ),
    ).toBe(true);
  });

  it('a median of exactly 30 minutes has no badge', () => {
    expect(
      isFastReply(
        times(5, () => accepted(30)),
        NOW,
      ),
    ).toBe(false);
  });

  it('a declined request counts with its answer time too', () => {
    const rows = [accepted(5), accepted(5), declined(45), declined(45), declined(45)];
    expect(medianAnswerMinutes(rows, NOW)).toBe(45);
    expect(isFastReply(rows, NOW)).toBe(false);
  });
});

describe('Top noté: 4.8 and 10 reviews', () => {
  it('9 reviews has no badge, 10 has it', () => {
    expect(isTopRated(4.9, 9)).toBe(false);
    expect(isTopRated(4.9, 10)).toBe(true);
  });

  it('4.79 has no badge, 4.8 has it', () => {
    expect(isTopRated(4.79, 40)).toBe(false);
    expect(isTopRated(4.8, 40)).toBe(true);
  });
});

describe('50 travaux / 100 travaux', () => {
  it('49 has none, 50 has "50 travaux", 99 still "50", 100 has "100 travaux"', () => {
    expect(jobsBadge(49)).toBeNull();
    expect(jobsBadge(50)).toBe('JOBS_50');
    expect(jobsBadge(99)).toBe('JOBS_50');
    expect(jobsBadge(100)).toBe('JOBS_100');
  });
});

describe('Nouveau: fewer than 5 requests', () => {
  it('4 requests is new, 5 is not', () => {
    expect(isNewProvider(4)).toBe(true);
    expect(isNewProvider(5)).toBe(false);
  });
});

describe('Client fiable: 24 hours', () => {
  it('cancelled 23 h 59 before is last minute, 24 h before is not', () => {
    const scheduledAt = ago(-30 * DAY);
    expect(
      isLastMinute({
        scheduledAt,
        cancelledAt: new Date(scheduledAt.getTime() - 24 * HOUR + MINUTE),
      }),
    ).toBe(true);
    expect(
      isLastMinute({ scheduledAt, cancelledAt: new Date(scheduledAt.getTime() - 24 * HOUR) }),
    ).toBe(false);
  });

  it('cancelled after the time of the booking is last minute', () => {
    const scheduledAt = ago(2 * DAY);
    expect(isLastMinute({ scheduledAt, cancelledAt: ago(DAY) })).toBe(true);
  });
});

describe('Avis utiles: 10 reviews, Fidèle: 5 with one provider', () => {
  it('9 reviews has no badge, 10 has it', () => {
    expect(hasHelpfulReviews(9)).toBe(false);
    expect(hasHelpfulReviews(10)).toBe(true);
  });

  it('4 finished bookings with one provider has no badge, 5 has it', () => {
    expect(isLoyal(4)).toBe(false);
    expect(isLoyal(5)).toBe(true);
  });
});

describe('Membre depuis: the year in Tunis', () => {
  it('31 December 22:59 UTC is still that year in Tunis, 23:00 UTC is the next one', () => {
    expect(signUpYear(new Date('2025-12-31T22:59:59Z'))).toBe(2025);
    expect(signUpYear(new Date('2025-12-31T23:00:00Z'))).toBe(2026);
  });
});

describe('a badge is lost when its rule is no longer true', () => {
  const provider: ProviderFacts = {
    status: 'APPROVED',
    ratingAvg: 4.8,
    ratingCount: 10,
    totalRequests: 120,
    completedJobs: 100,
    recentRequests: times(20, () => accepted(10)),
  };

  it('a provider with every badge they can have', () => {
    expect(ids(providerBadges(provider, NOW))).toEqual([
      'VERIFIED',
      'TOP_RATED',
      'FAST_REPLY',
      'RELIABLE',
      'JOBS_100',
    ]);
  });

  it('loses "Top noté" when a low review brings the rating under 4.8', () => {
    expect(
      ids(providerBadges({ ...provider, ratingAvg: 4.71, ratingCount: 11 }, NOW)),
    ).not.toContain('TOP_RATED');
  });

  it('loses "Fiable" after declining 2 more requests (20 of 22 = 90 %)', () => {
    const facts = {
      ...provider,
      recentRequests: [...provider.recentRequests, declined(), declined()],
    };
    expect(ids(providerBadges(facts, NOW))).not.toContain('RELIABLE');
  });

  it('loses "Répond vite" when the answers get slow', () => {
    const facts = { ...provider, recentRequests: times(20, () => accepted(45)) };
    expect(ids(providerBadges(facts, NOW))).not.toContain('FAST_REPLY');
  });

  it('loses "Fiable" and "Répond vite" when 90 days pass without a request', () => {
    const later = new Date(NOW.getTime() + 90 * DAY);
    const badges = ids(providerBadges(provider, later));
    expect(badges).not.toContain('RELIABLE');
    expect(badges).not.toContain('FAST_REPLY');
    expect(badges).toContain('JOBS_100');
  });

  it('loses "Vérifié" when an admin suspends the provider', () => {
    expect(ids(providerBadges({ ...provider, status: 'SUSPENDED' }, NOW))).not.toContain(
      'VERIFIED',
    );
  });

  it('loses "Nouveau" at the fifth request', () => {
    const fresh: ProviderFacts = {
      ...provider,
      totalRequests: 4,
      completedJobs: 0,
      recentRequests: [],
    };
    expect(ids(providerBadges(fresh, NOW))).toContain('NEW');
    expect(ids(providerBadges({ ...fresh, totalRequests: 5 }, NOW))).not.toContain('NEW');
  });

  const client: ClientFacts = {
    createdAt: new Date('2026-01-10T10:00:00Z'),
    reviewsWritten: 10,
    completedBookings: 6,
    mostWithOneProvider: 5,
    cancellations: [],
    noShowReports: [],
  };

  it('a client loses "Client fiable" after a last-minute cancellation, and gets it back 90 days later', () => {
    const cancelledAt = ago(DAY);
    const facts = { ...client, cancellations: [{ scheduledAt: ago(DAY - 2 * HOUR), cancelledAt }] };
    expect(ids(clientBadges(client, NOW))).toContain('RELIABLE_CLIENT');
    expect(ids(clientBadges(facts, NOW))).not.toContain('RELIABLE_CLIENT');
    const later = new Date(NOW.getTime() + 90 * DAY);
    expect(ids(clientBadges(facts, later))).toContain('RELIABLE_CLIENT');
  });

  it('a client loses "Client fiable" after a no-show report', () => {
    expect(ids(clientBadges({ ...client, noShowReports: [ago(HOUR)] }, NOW))).not.toContain(
      'RELIABLE_CLIENT',
    );
  });
});
