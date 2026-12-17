import { BookingStatus, ProviderStatus, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { lastWeeks, WEEKS_SHOWN } from './weeks';

// The numbers of the admin overview (GET /api/admin/stats, docs/api-contract.md, "Admin").
// Everything is counted by the database (groupBy, count, aggregate): no row is loaded.
// The weeks (Monday 00:00 in Tunis) are in ./weeks.ts.

export type AdminStats = {
  users: { total: number; clients: number; providers: number; admins: number };
  providers: { pending: number; approved: number; suspended: number };
  reviews: { count: number; average: number | null };
  bookings: { thisWeek: number; byStatus: Record<BookingStatus, number> };
  // The reports an admin still has to handle: OPEN (new) and IN_REVIEW (being handled).
  reports: { open: number };
  bookingsPerWeek: { weekStart: string; count: number }[];
};

// What a groupBy returns: one row per value that exists. A value with no row is 0.
function countOf<Row extends { _count: { _all: number } }>(
  groups: readonly Row[],
  isWanted: (row: Row) => boolean,
): number {
  const group = groups.find(isWanted);
  return group ? group._count._all : 0;
}

export async function getAdminStats(now: Date = new Date()): Promise<AdminStats> {
  const weeks = lastWeeks(now, WEEKS_SHOWN);

  const [userGroups, providerGroups, bookingGroups, reviewStats, openReports, weekCounts] =
    await Promise.all([
      prisma.user.groupBy({ by: ['role'], _count: { _all: true } }),
      prisma.providerProfile.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.booking.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.review.aggregate({ _count: { _all: true }, _avg: { rating: true } }),
      prisma.report.count({ where: { status: { in: ['OPEN', 'IN_REVIEW'] } } }),
      // "A booking of this week" is a booking made this week (createdAt).
      Promise.all(
        weeks.map((week) =>
          prisma.booking.count({ where: { createdAt: { gte: week.start, lt: week.end } } }),
        ),
      ),
    ]);

  const clients = countOf(userGroups, (row) => row.role === Role.CLIENT);
  const providers = countOf(userGroups, (row) => row.role === Role.PROVIDER);
  const admins = countOf(userGroups, (row) => row.role === Role.ADMIN);
  const bookingsWith = (status: BookingStatus) =>
    countOf(bookingGroups, (row) => row.status === status);
  const providersWith = (status: ProviderStatus) =>
    countOf(providerGroups, (row) => row.status === status);
  const average = reviewStats._avg.rating;

  return {
    users: { total: clients + providers + admins, clients, providers, admins },
    providers: {
      pending: providersWith(ProviderStatus.PENDING),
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
      },
    },
    reports: { open: openReports },
    bookingsPerWeek: weeks.map((week, index) => ({
      weekStart: week.weekStart,
      count: weekCounts[index],
    })),
  };
}
