import type { Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { loadClientFacts, loadProviderFacts } from './batch';
import {
  acceptanceRate,
  answeredCount,
  clientBadges,
  medianAnswerMinutes,
  providerBadges,
  type ClientBadge,
  type ProviderBadge,
} from './rules';

// "Mes badges" (GET /api/account/badges, docs/api-contract.md "My badges"): the badges of the
// logged-in user, and the numbers that say how far they are from the missing ones. The same facts and
// rules as everywhere else (batch.ts, rules.ts), so the screen never disagrees with a card.

export type ProviderProgress = {
  // Requests answered in the last 90 days, and the two numbers that need at least 5 of them: null
  // below 5 (no percentage, never "0 %").
  answeredRequests: number;
  acceptanceRate: number | null;
  medianAnswerMinutes: number | null;
  ratingAvg: number;
  ratingCount: number;
  completedJobs: number;
  totalRequests: number;
};

export type ClientProgress = {
  reviewsWritten: number;
  completedBookings: number;
  mostWithOneProvider: number;
};

export type MyBadges =
  | { role: 'PROVIDER'; badges: ProviderBadge[]; progress: ProviderProgress }
  | { role: 'CLIENT'; badges: ClientBadge[]; progress: ClientProgress };

// null when there is nothing to show: a provider account without a profile, or a user that is gone.
export async function myBadges(
  user: { id: string; role: Role },
  now: Date = new Date(),
): Promise<MyBadges | null> {
  if (user.role === 'PROVIDER') {
    const profile = await prisma.providerProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });
    if (profile === null) return null;
    const facts = (await loadProviderFacts([profile.id], now)).get(profile.id);
    if (facts === undefined) return null;
    return {
      role: 'PROVIDER',
      badges: providerBadges(facts, now),
      progress: {
        answeredRequests: answeredCount(facts.recentRequests, now),
        acceptanceRate: acceptanceRate(facts.recentRequests, now),
        medianAnswerMinutes: medianAnswerMinutes(facts.recentRequests, now),
        ratingAvg: facts.ratingAvg,
        ratingCount: facts.ratingCount,
        completedJobs: facts.completedJobs,
        totalRequests: facts.totalRequests,
      },
    };
  }

  const facts = (await loadClientFacts([user.id], now)).get(user.id);
  if (facts === undefined) return null;
  return {
    role: 'CLIENT',
    badges: clientBadges(facts, now),
    progress: {
      reviewsWritten: facts.reviewsWritten,
      completedBookings: facts.completedBookings,
      mostWithOneProvider: facts.mostWithOneProvider,
    },
  };
}
