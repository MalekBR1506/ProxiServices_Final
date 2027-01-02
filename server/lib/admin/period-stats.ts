import { BookingStatus, type Governorate, Role } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import type { PeriodUnit, StatsWindow } from './periods';

// The numbers of one period of the admin overview (GET /api/admin/stats?period=7d|30d|12m, the
// `period` object, docs/api-contract.md, "Stats"). Counted by the database (groupBy, count, one AVG):
// no booking, user or report row is loaded. Only the names of the trades and the areas of the
// providers that have bookings are read, to label the rankings. Nothing personal leaves: no name, no
// email, no phone, no address.
//
// What "in the period" means:
//   - a new client or provider: an account (role CLIENT or PROVIDER) created in the period. A deleted
//     account still counts: it did sign up then.
//   - a booking: a booking made (createdAt) in the period, whatever its status today.
//   - the rates: COMPLETED (or CANCELLED) bookings of the period / all bookings of the period, in %
//     with one decimal, null when there is no booking. DECLINED is not a cancellation.
//   - the top trades: the bookings of the period by the trade (category) of their service. A booking
//     whose service was deleted has no trade and is left out of this ranking only.
//   - the top areas: the bookings of the period by the area of the provider ("La Marsa", "Sfax"), with
//     its governorate. A provider without an area yet is left out.
//   - resolved reports: reports closed (RESOLVED or REJECTED, resolvedAt) in the period, and the average
//     time it took to close them, in days with one decimal (null when none was closed).
// Two numbers are not about the period but about now: the providers waiting for validation (PENDING)
// and the open reports (OPEN or IN_REVIEW). They are given here too, so the screen reads one object.

export const TOP_COUNT = 5;

const STATUSES = Object.values(BookingStatus);

export type ByStatus = Record<BookingStatus, number>;

export type PeriodStats = {
  period: StatsWindow['period'];
  unit: PeriodUnit;
  from: string;
  to: string;
  newClients: number;
  newProviders: number;
  pendingProviders: number;
  bookings: {
    total: number;
    byStatus: ByStatus;
    completionRate: number | null;
    cancellationRate: number | null;
    series: { start: string; total: number; byStatus: ByStatus }[];
  };
  topTrades: {
    slug: string;
    nameFr: string;
    nameAr: string;
    nameEn: string;
    icon: string;
    bookings: number;
  }[];
  topAreas: { area: string; governorate: Governorate | null; bookings: number }[];
  reports: { open: number; resolved: number; avgResolutionDays: number | null };
};

type StatusGroup = { status: BookingStatus; _count: { _all: number } };

function byStatusOf(groups: readonly StatusGroup[]): ByStatus {
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0])) as ByStatus;
  for (const group of groups) counts[group.status] = group._count._all;
  return counts;
}

const sum = (counts: ByStatus) => STATUSES.reduce((total, status) => total + counts[status], 0);

// A share of the total in %, with one decimal; null when the total is 0.
export function rate(part: number, total: number): number | null {
  return total === 0 ? null : Math.round((part / total) * 1000) / 10;
}

const SECONDS_PER_DAY = 86_400;

// The database gives the average as a number, a string or a decimal, and null when nothing was closed.
export function secondsToDays(seconds: unknown): number | null {
  if (seconds === null || seconds === undefined) return null;
  const value = Number(String(seconds));
  return Number.isFinite(value) ? Math.round((value / SECONDS_PER_DAY) * 10) / 10 : null;
}

// The largest first; equal counts by name, so the order never changes between two calls.
function topOf<Item>(items: Item[], count: (item: Item) => number, name: (item: Item) => string) {
  return items
    .filter((item) => count(item) > 0)
    .sort((a, b) => count(b) - count(a) || name(a).localeCompare(name(b)))
    .slice(0, TOP_COUNT);
}

export async function getPeriodStats(
  window: StatsWindow,
  now: { pendingProviders: number; openReports: number },
): Promise<PeriodStats> {
  const inPeriod = { gte: window.start, lt: window.end };

  const [newUsers, statusGroups, series, serviceGroups, providerGroups, resolved, closing] =
    await Promise.all([
      prisma.user.groupBy({
        by: ['role'],
        where: { role: { in: [Role.CLIENT, Role.PROVIDER] }, createdAt: inPeriod },
        _count: { _all: true },
      }),
      prisma.booking.groupBy({
        by: ['status'],
        where: { createdAt: inPeriod },
        _count: { _all: true },
      }),
      Promise.all(
        window.buckets.map((bucket) =>
          prisma.booking.groupBy({
            by: ['status'],
            where: { createdAt: { gte: bucket.start, lt: bucket.end } },
            _count: { _all: true },
          }),
        ),
      ),
      prisma.booking.groupBy({
        by: ['serviceId'],
        where: { createdAt: inPeriod, serviceId: { not: null } },
        _count: { _all: true },
      }),
      prisma.booking.groupBy({
        by: ['providerId'],
        where: { createdAt: inPeriod },
        _count: { _all: true },
      }),
      prisma.report.count({ where: { resolvedAt: inPeriod } }),
      prisma.$queryRaw<{ seconds: unknown }[]>`
        SELECT AVG(TIMESTAMPDIFF(SECOND, createdAt, resolvedAt)) AS seconds
        FROM reports WHERE resolvedAt >= ${window.start} AND resolvedAt < ${window.end}`,
    ]);

  // The labels of the rankings: the trade of each booked service, the area of each provider.
  const serviceIds = serviceGroups.flatMap((group) => (group.serviceId ? [group.serviceId] : []));
  const providerIds = providerGroups.map((group) => group.providerId);
  const [services, profiles] = await Promise.all([
    serviceIds.length === 0
      ? []
      : prisma.service.findMany({
          where: { id: { in: serviceIds } },
          select: {
            id: true,
            category: {
              select: { slug: true, nameFr: true, nameAr: true, nameEn: true, icon: true },
            },
          },
        }),
    providerIds.length === 0
      ? []
      : prisma.providerProfile.findMany({
          where: { id: { in: providerIds } },
          select: { id: true, area: true, governorate: true },
        }),
  ]);

  const trades = new Map<string, PeriodStats['topTrades'][number]>();
  for (const group of serviceGroups) {
    const category = services.find((service) => service.id === group.serviceId)?.category;
    if (!category) continue;
    const trade = trades.get(category.slug) ?? { ...category, bookings: 0 };
    trade.bookings += group._count._all;
    trades.set(category.slug, trade);
  }

  // Keyed by governorate and area, so two areas with the same name in two governorates stay apart.
  const areas = new Map<string, PeriodStats['topAreas'][number]>();
  for (const group of providerGroups) {
    const profile = profiles.find((candidate) => candidate.id === group.providerId);
    if (!profile?.area) continue;
    const key = `${profile.governorate ?? ''}|${profile.area}`;
    const row = areas.get(key) ?? {
      area: profile.area,
      governorate: profile.governorate,
      bookings: 0,
    };
    row.bookings += group._count._all;
    areas.set(key, row);
  }

  const byStatus = byStatusOf(statusGroups);
  const total = sum(byStatus);
  const newOf = (role: Role) => newUsers.find((group) => group.role === role)?._count._all ?? 0;

  return {
    period: window.period,
    unit: window.unit,
    from: window.from,
    to: window.to,
    newClients: newOf(Role.CLIENT),
    newProviders: newOf(Role.PROVIDER),
    pendingProviders: now.pendingProviders,
    bookings: {
      total,
      byStatus,
      completionRate: rate(byStatus.COMPLETED, total),
      cancellationRate: rate(byStatus.CANCELLED, total),
      series: window.buckets.map((bucket, index) => {
        const counts = byStatusOf(series[index]);
        return { start: bucket.label, total: sum(counts), byStatus: counts };
      }),
    },
    topTrades: topOf(
      [...trades.values()],
      (trade) => trade.bookings,
      (trade) => trade.nameFr,
    ),
    topAreas: topOf(
      [...areas.values()],
      (item) => item.bookings,
      (item) => item.area,
    ),
    reports: {
      open: now.openReports,
      resolved,
      avgResolutionDays: secondsToDays(closing[0]?.seconds),
    },
  };
}
