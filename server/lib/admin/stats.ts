import {
  BookingStatus,
  type Governorate,
  ProviderStatus,
  Role,
} from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { StatsPeriod } from '@/lib/validation/admin';

import { getPeriodStats, secondsToDays, type PeriodStats } from './period-stats';
import { statsWindow } from './periods';
import { lastWeeks, WEEKS_SHOWN } from './weeks';

// The numbers of the admin overview (GET /api/admin/stats, docs/api-contract.md, "Admin").
// Everything is counted by the database (groupBy, count, aggregate): no row is loaded.
// The weeks (Monday 00:00 in Tunis) are in ./weeks.ts. The numbers of the chosen period (7d, 30d, 12m)
// are in `period` (./period-stats.ts); every other field is about all time, whatever the period.

export type AdminStats = {
  users: { total: number; clients: number; providers: number; admins: number };
  providers: { pending: number; approved: number; suspended: number };
  reviews: { count: number; average: number | null };
  bookings: { thisWeek: number; byStatus: Record<BookingStatus, number> };
  // The reports an admin still has to handle: OPEN (new) and IN_REVIEW (being handled), and the average
  // time to close one (RESOLVED or REJECTED), in days with one decimal, null when none is closed.
  reports: { open: number; avgResolutionDays: number | null };
  bookingsPerWeek: { weekStart: string; count: number }[];
  // The providers (every status) of each governorate, most first; a governorate with none is left
  // out, and the providers without a position yet are the `null` row, always last.
  providersByGovernorate: { governorate: Governorate | null; count: number }[];
  period: PeriodStats;
};

// Most providers first; the same count in alphabetical order of the code; null last.
function byGovernorate(
  groups: readonly { governorate: Governorate | null; _count: { _all: number } }[],
): AdminStats['providersByGovernorate'] {
  return groups
    .map((group) => ({ governorate: group.governorate, count: group._count._all }))
    .filter((row) => row.count > 0)
    .sort((a, b) => {
      if (a.governorate === null || b.governorate === null) return a.governorate === null ? 1 : -1;
      return b.count - a.count || a.governorate.localeCompare(b.governorate);
    });
}

// What a groupBy returns: one row per value that exists. A value with no row is 0.
function countOf<Row extends { _count: { _all: number } }>(
  groups: readonly Row[],
  isWanted: (row: Row) => boolean,
): number {
  const group = groups.find(isWanted);
  return group ? group._count._all : 0;
}

export async function getAdminStats(
  now: Date = new Date(),
  period: StatsPeriod = '7d',
): Promise<AdminStats> {
  const weeks = lastWeeks(now, WEEKS_SHOWN);

  const [
    userGroups,
    providerGroups,
    bookingGroups,
    reviewStats,
    openReports,
    closing,
    weekCounts,
    governorateGroups,
  ] = await Promise.all([
    prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
    prisma.providerProfile.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.review.aggregate({ _count: { _all: true }, _avg: { rating: true } }),
    prisma.report.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
    // The average, counted by the database, of the seconds between the creation of a report and the
    // moment it was closed. Prisma has no aggregate for the difference of two dates.
    prisma.$queryRaw<{ seconds: unknown }[]>`
        SELECT AVG(TIMESTAMPDIFF(SECOND, createdAt, resolvedAt)) AS seconds
        FROM reports WHERE resolvedAt IS NOT NULL`,
    // "A booking of this week" is a booking made this week (createdAt).
    Promise.all(
      weeks.map((week) =>
        prisma.booking.count({ where: { createdAt: { gte: week.start, lt: week.end } } }),
      ),
    ),
    prisma.providerProfile.groupBy({ by: ['governorate'], _count: { _all: true } }),
  ]);

  const clients = countOf(userGroups, (row) => row.role === Role.CLIENT);
  const providers = countOf(userGroups, (row) => row.role === Role.PROVIDER);
  const admins = countOf(userGroups, (row) => row.role === Role.ADMIN);
  const bookingsWith = (status: BookingStatus) =>
    countOf(bookingGroups, (row) => row.status === status);
  const providersWith = (status: ProviderStatus) =>
    countOf(providerGroups, (row) => row.status === status);
  const average = reviewStats._avg.rating;
  const pending = providersWith(ProviderStatus.PENDING);
  const periodStats = await getPeriodStats(statsWindow(period, now), {
    pendingProviders: pending,
    openReports,
  });

  return {
    users: { total: clients + providers + admins, clients, providers, admins },
    providers: {
      pending,
      approved: providersWith(ProviderStatus.APPROVED),
      suspended: providersWith(ProviderStatus.SUSPENDED),
    },
    reviews: {
      count: reviewStats._count._all,
      // One decimal, null when there is no review.
      average: average === null ? null : Math.round(average * 10) / 10,
    },
    bookings: {
      thisWeek: weekCounts[weekCounts.length - 1],
      byStatus: {
        PENDING: bookingsWith(BookingStatus.PENDING),
        ACCEPTED: bookingsWith(BookingStatus.ACCEPTED),
        DECLINED: bookingsWith(BookingStatus.DECLINED),
        IN_PROGRESS: bookingsWith(BookingStatus.IN_PROGRESS),
        COMPLETED: bookingsWith(BookingStatus.COMPLETED),
        CANCELLED: bookingsWith(BookingStatus.CANCELLED),
        EXPIRED: bookingsWith(BookingStatus.EXPIRED),
      },
    },
    reports: { open: openReports, avgResolutionDays: secondsToDays(closing[0]?.seconds) },
    bookingsPerWeek: weeks.map((week, index) => ({
      weekStart: week.weekStart,
      count: weekCounts[index],
    })),
    providersByGovernorate: byGovernorate(governorateGroups),
    period: periodStats,
  };
}
