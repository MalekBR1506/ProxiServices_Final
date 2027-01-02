import { prisma } from '@/lib/prisma';

import {
  clientBadges,
  providerBadges,
  windowStart,
  type ClientBadge,
  type ClientFacts,
  type ProviderBadge,
  type ProviderFacts,
  type RequestRow,
} from './rules';

// The facts the badge rules need (rules.ts), for MANY providers or clients at once: a fixed number of
// grouped queries whatever the number of ids (3 for providers, 5 for clients), never one query per
// provider. A page of the search computes the badges of its 20 providers with the same 3 queries.
//
// The badges are only added to what the routes send: they never change the order of the search
// (lib/search/sort.ts does not read them).

function groupBy<T>(rows: readonly T[], key: (row: T) => string): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const id = key(row);
    const group = groups.get(id);
    if (group) group.push(row);
    else groups.set(id, [row]);
  }
  return groups;
}

// One entry per id that exists (an unknown id is left out).
export async function loadProviderFacts(
  ids: readonly string[],
  now: Date,
): Promise<Map<string, ProviderFacts>> {
  if (ids.length === 0) return new Map();
  const providerId = { in: [...new Set(ids)] };

  const [profiles, perStatus, recent] = await Promise.all([
    prisma.providerProfile.findMany({
      where: { id: providerId },
      select: { id: true, status: true, ratingAvg: true, ratingCount: true },
    }),
    // Every request ever sent, by status: the total ("Nouveau") and the finished jobs ("50 travaux").
    prisma.booking.groupBy({
      by: ['providerId', 'status'],
      where: { providerId },
      _count: { _all: true },
    }),
    // The requests sent in the last 90 days: the answer times and the acceptance rate.
    prisma.booking.findMany({
      where: { providerId, createdAt: { gte: windowStart(now) } },
      select: {
        providerId: true,
        createdAt: true,
        status: true,
        acceptedAt: true,
        updatedAt: true,
      },
    }),
  ]);

  const counts = groupBy(perStatus, (row) => row.providerId);
  const requests = groupBy(recent, (row) => row.providerId);

  return new Map(
    profiles.map((profile): [string, ProviderFacts] => {
      const statuses = counts.get(profile.id) ?? [];
      const rows: RequestRow[] = (requests.get(profile.id) ?? []).map((row) => ({
        createdAt: row.createdAt,
        status: row.status,
        acceptedAt: row.acceptedAt,
        updatedAt: row.updatedAt,
      }));
      return [
        profile.id,
        {
          status: profile.status,
          ratingAvg: profile.ratingAvg,
          ratingCount: profile.ratingCount,
          totalRequests: statuses.reduce((sum, row) => sum + row._count._all, 0),
          completedJobs: statuses.find((row) => row.status === 'COMPLETED')?._count._all ?? 0,
          recentRequests: rows,
        },
      ];
    }),
  );
}

// The badges of each provider, by provider profile id. An unknown id gets no entry.
export async function providerBadgesFor(
  ids: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, ProviderBadge[]>> {
  const facts = await loadProviderFacts(ids, now);
  return new Map([...facts].map(([id, fact]) => [id, providerBadges(fact, now)]));
}

// One entry per user id that exists.
export async function loadClientFacts(
  ids: readonly string[],
  now: Date,
): Promise<Map<string, ClientFacts>> {
  if (ids.length === 0) return new Map();
  const clientId = { in: [...new Set(ids)] };
  const since = windowStart(now);

  const [users, reviews, completed, cancelled, reports] = await Promise.all([
    prisma.user.findMany({ where: { id: clientId }, select: { id: true, createdAt: true } }),
    prisma.review.groupBy({ by: ['clientId'], where: { clientId }, _count: { _all: true } }),
    // Finished bookings, by client and provider: the total and the most with one provider ("Fidèle").
    prisma.booking.groupBy({
      by: ['clientId', 'providerId'],
      where: { clientId, status: 'COMPLETED' },
      _count: { _all: true },
    }),
    // Cancelled in the last 90 days. Only the client cancels (docs/bookings.md), except when an account
    // is deleted: the bookings of a provider who deleted their account are cancelled for them
    // (lib/account/delete.ts), which is not the client's doing, so those are left out.
    prisma.booking.findMany({
      where: {
        clientId,
        status: 'CANCELLED',
        updatedAt: { gte: since },
        provider: { user: { deletedAt: null } },
      },
      select: { clientId: true, scheduledAt: true, updatedAt: true },
    }),
    // "No-show" reports of the last 90 days on the bookings of the client. A report an admin rejected
    // does not count. The author is checked below: only the provider's reports are about the client
    // (a client can report that the PROVIDER did not come).
    prisma.report.findMany({
      where: {
        reason: 'NO_SHOW',
        status: { not: 'REJECTED' },
        createdAt: { gte: since },
        booking: { clientId },
      },
      select: { createdAt: true, reporterId: true, booking: { select: { clientId: true } } },
    }),
  ]);

  const reviewCount = new Map(reviews.map((row) => [row.clientId, row._count._all]));
  const finished = groupBy(completed, (row) => row.clientId);
  const cancellations = groupBy(cancelled, (row) => row.clientId);
  const noShows = groupBy(
    reports.filter((report) => report.reporterId !== report.booking.clientId),
    (report) => report.booking.clientId,
  );

  return new Map(
    users.map((user): [string, ClientFacts] => {
      const perProvider = (finished.get(user.id) ?? []).map((row) => row._count._all);
      return [
        user.id,
        {
          createdAt: user.createdAt,
          reviewsWritten: reviewCount.get(user.id) ?? 0,
          completedBookings: perProvider.reduce((sum, count) => sum + count, 0),
          mostWithOneProvider: Math.max(0, ...perProvider),
          cancellations: (cancellations.get(user.id) ?? []).map((row) => ({
            scheduledAt: row.scheduledAt,
            cancelledAt: row.updatedAt,
          })),
          noShowReports: (noShows.get(user.id) ?? []).map((report) => report.createdAt),
        },
      ];
    }),
  );
}

// The badges of each client, by user id. An unknown id gets no entry.
export async function clientBadgesFor(
  ids: readonly string[],
  now: Date = new Date(),
): Promise<Map<string, ClientBadge[]>> {
  const facts = await loadClientFacts(ids, now);
  return new Map([...facts].map(([id, fact]) => [id, clientBadges(fact, now)]));
}
