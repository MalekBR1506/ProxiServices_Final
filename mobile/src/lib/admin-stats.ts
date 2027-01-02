import type { AppLanguage } from '@/i18n/languages';
import { api } from '@/lib/api';
import { LOCALES } from '@/lib/format';

// The numbers of the admin overview (GET /api/admin/stats, docs/api-contract.md "Admin", "Stats"): the
// type of the answer, the request and the small pure helpers of the screen. No React here, so everything
// is tested in __tests__/admin-stats.test.ts.

export type WeekCount = { weekStart: string; count: number };

export type AdminStats = {
  users: { total: number; clients: number; providers: number; admins: number };
  providers: { pending: number; approved: number; suspended: number };
  reviews: { count: number; average: number | null };
  bookings: { thisWeek: number; byStatus: Record<string, number> };
  reports: { open: number; avgResolutionDays: number | null };
  // The last 8 weeks, oldest first; a week starts on Monday at midnight in Tunis ('YYYY-MM-DD').
  bookingsPerWeek: WeekCount[];
  // The numbers of the chosen period (?period=7d|30d|12m). Missing from an older server.
  period?: PeriodStats;
};

export const STATS_PERIODS = ['7d', '30d', '12m'] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];
export type PeriodUnit = 'day' | 'week' | 'month';

export type ByStatus = Record<string, number>;

export type TopTrade = {
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
  bookings: number;
};

export type PeriodStats = {
  period: StatsPeriod;
  unit: PeriodUnit;
  // The first and the last day of the period in Tunis, both included ('YYYY-MM-DD').
  from: string;
  to: string;
  newClients: number;
  newProviders: number;
  // Now, not in the period.
  pendingProviders: number;
  bookings: {
    total: number;
    byStatus: ByStatus;
    // In %, one decimal; null when there is no booking in the period.
    completionRate: number | null;
    cancellationRate: number | null;
    // Oldest first: one item per day (7d), week (30d) or month (12m); `start` is its first day.
    series: { start: string; total: number; byStatus: ByStatus }[];
  };
  topTrades: TopTrade[];
  // The areas of the providers ("La Marsa", "Sfax") with the most bookings, with their governorate.
  topAreas: { area: string; governorate: string | null; bookings: number }[];
  // `open` is now, not in the period.
  reports: { open: number; resolved: number; avgResolutionDays: number | null };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const isCountOrNull = (value: unknown) => value === null || isCount(value);

function isWeek(value: unknown): value is WeekCount {
  return isRecord(value) && isDay(value.weekStart) && isCount(value.count);
}

// Only the fields the screen reads are checked: an answer without them is not shown as zeros.
export function isAdminStats(value: unknown): value is AdminStats {
  if (!isRecord(value)) return false;
  const { users, providers, bookings, reports, bookingsPerWeek } = value;
  return (
    isRecord(users) &&
    isCount(users.total) &&
    isRecord(providers) &&
    isCount(providers.pending) &&
    isRecord(bookings) &&
    isCount(bookings.thisWeek) &&
    isRecord(reports) &&
    isCount(reports.open) &&
    Array.isArray(bookingsPerWeek) &&
    bookingsPerWeek.every(isWeek)
  );
}

// The period object: only the fields the screen reads are checked.
export function isPeriodStats(value: unknown): value is PeriodStats {
  if (!isRecord(value)) return false;
  const { bookings, reports, topTrades, topAreas } = value;
  return (
    (STATS_PERIODS as readonly unknown[]).includes(value.period) &&
    (value.unit === 'day' || value.unit === 'week' || value.unit === 'month') &&
    isDay(value.from) &&
    isDay(value.to) &&
    isCount(value.newClients) &&
    isCount(value.newProviders) &&
    isCount(value.pendingProviders) &&
    isRecord(bookings) &&
    isCount(bookings.total) &&
    isCountOrNull(bookings.completionRate) &&
    isCountOrNull(bookings.cancellationRate) &&
    Array.isArray(bookings.series) &&
    bookings.series.every((item) => isRecord(item) && isDay(item.start) && isCount(item.total)) &&
    Array.isArray(topTrades) &&
    topTrades.every(
      (item) =>
        isRecord(item) &&
        typeof item.slug === 'string' &&
        typeof item.nameFr === 'string' &&
        isCount(item.bookings),
    ) &&
    Array.isArray(topAreas) &&
    topAreas.every(
      (item) =>
        isRecord(item) &&
        typeof item.area === 'string' &&
        (item.governorate === null || typeof item.governorate === 'string') &&
        isCount(item.bookings),
    ) &&
    isRecord(reports) &&
    isCount(reports.open) &&
    isCount(reports.resolved) &&
    isCountOrNull(reports.avgResolutionDays)
  );
}

export function statsPath(period?: StatsPeriod): string {
  return period ? `/api/admin/stats?period=${period}` : '/api/admin/stats';
}

// With a period, the answer must carry the numbers of that period (stats.period).
export async function fetchAdminStats(
  signal?: AbortSignal,
  period?: StatsPeriod,
): Promise<AdminStats> {
  const body = await api.get<{ stats?: unknown }>(statsPath(period), { signal });
  if (!isRecord(body) || !isAdminStats(body.stats)) {
    throw new Error('Unexpected answer of GET /api/admin/stats');
  }
  const stats = body.stats;
  if (period && !(isPeriodStats(stats.period) && stats.period.period === period)) {
    throw new Error('Unexpected answer of GET /api/admin/stats: no period');
  }
  return stats;
}

// The four tiles of the overview, in their order. `alert` tiles are the things an admin has to handle:
// they use the dark tile when there is at least one.
export type OverviewTileKey = 'users' | 'pendingProviders' | 'bookingsThisWeek' | 'openReports';

export type OverviewTile = { key: OverviewTileKey; value: number; alert: boolean };

export function overviewTiles(stats: AdminStats): OverviewTile[] {
  return [
    { key: 'users', value: stats.users.total, alert: false },
    { key: 'pendingProviders', value: stats.providers.pending, alert: stats.providers.pending > 0 },
    { key: 'bookingsThisWeek', value: stats.bookings.thisWeek, alert: false },
    { key: 'openReports', value: stats.reports.open, alert: stats.reports.open > 0 },
  ];
}

// ---------- The numbers of a period (the period switch of the Résumé tab) ----------

// Where a tile leads: the admin tab that lists those items, with its filter.
export type TileTarget =
  | { pathname: '/providers'; params: { status: 'PENDING' } }
  | { pathname: '/reports'; params: { filter: 'open' | 'resolved' } };

export type PeriodTileKey =
  | 'newClients'
  | 'newProviders'
  | 'pendingProviders'
  | 'bookings'
  | 'completionRate'
  | 'cancellationRate'
  | 'openReports'
  | 'resolvedReports'
  | 'avgResolutionDays';

export type PeriodTile = {
  key: PeriodTileKey;
  // null: nothing to compute (a rate without any booking, no report closed): the screen shows a dash.
  value: number | null;
  // How to write it: a count, a percentage, a number of days.
  kind: 'count' | 'percent' | 'days';
  // The dark "to handle" tile.
  alert: boolean;
  // No target: the app has no list for it (no list of the users or of the bookings for an admin).
  target?: TileTarget;
};

const TO_VALIDATE: TileTarget = { pathname: '/providers', params: { status: 'PENDING' } };

export function periodTiles(stats: PeriodStats): PeriodTile[] {
  const pending = stats.pendingProviders;
  const open = stats.reports.open;
  return [
    { key: 'newClients', value: stats.newClients, kind: 'count', alert: false },
    // A new provider waits for validation: it leads to the providers to validate.
    {
      key: 'newProviders',
      value: stats.newProviders,
      kind: 'count',
      alert: false,
      target: TO_VALIDATE,
    },
    {
      key: 'pendingProviders',
      value: pending,
      kind: 'count',
      alert: pending > 0,
      target: TO_VALIDATE,
    },
    { key: 'bookings', value: stats.bookings.total, kind: 'count', alert: false },
    { key: 'completionRate', value: stats.bookings.completionRate, kind: 'percent', alert: false },
    {
      key: 'cancellationRate',
      value: stats.bookings.cancellationRate,
      kind: 'percent',
      alert: false,
    },
    {
      key: 'openReports',
      value: open,
      kind: 'count',
      alert: open > 0,
      target: { pathname: '/reports', params: { filter: 'open' } },
    },
    {
      key: 'resolvedReports',
      value: stats.reports.resolved,
      kind: 'count',
      alert: false,
      target: { pathname: '/reports', params: { filter: 'resolved' } },
    },
    {
      key: 'avgResolutionDays',
      value: stats.reports.avgResolutionDays,
      kind: 'days',
      alert: false,
      target: { pathname: '/reports', params: { filter: 'resolved' } },
    },
  ];
}

// A percentage of the server (already in %: 50, 16.7) written for the language: "50 %", "16.7%"...
export function formatPercent(value: number, language: AppLanguage): string {
  try {
    return new Intl.NumberFormat(LOCALES[language], {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(value / 100);
  } catch {
    return `${value} %`;
  }
}

// A day of the server ('YYYY-MM-DD') is a calendar day: it is read and written in UTC, so the time zone
// of the phone never moves it to the day before.
function formatDay(start: string, language: AppLanguage, options: Intl.DateTimeFormatOptions) {
  try {
    return new Intl.DateTimeFormat(LOCALES[language], { ...options, timeZone: 'UTC' }).format(
      new Date(`${start}T00:00:00Z`),
    );
  } catch {
    return start;
  }
}

// The short label of one bar, under the chart: the day ("3 déc."), the Monday of the week, the month.
export function pointLabel(start: string, unit: PeriodUnit, language: AppLanguage): string {
  return formatDay(
    start,
    language,
    unit === 'month' ? { month: 'short' } : { day: 'numeric', month: 'short' },
  );
}

// The longer name of one bar, for the tooltip and the list of the figures ("décembre 2026").
export function pointName(start: string, unit: PeriodUnit, language: AppLanguage): string {
  return formatDay(
    start,
    language,
    unit === 'month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' },
  );
}

// The points of the bar chart: one bar per item of the series, with its total.
export function seriesPoints(stats: PeriodStats): WeekCount[] {
  return stats.bookings.series.map((item) => ({ weekStart: item.start, count: item.total }));
}

export type RankedRow = { key: string; label: string; value: number; share: number };

// The rows of a ranking, in the order of the server (most first). `share` is the length of the bar:
// the value over the largest one, from 0 to 1.
export function rankedRows<Item>(
  items: readonly Item[],
  key: (item: Item) => string,
  label: (item: Item) => string,
  value: (item: Item) => number,
): RankedRow[] {
  const largest = Math.max(0, ...items.map(value));
  return items.map((item) => ({
    key: key(item),
    label: label(item),
    value: value(item),
    share: largest > 0 ? value(item) / largest : 0,
  }));
}

// The name of a trade in the language of the app (French when a name is missing).
export function tradeName(trade: TopTrade, language: AppLanguage): string {
  if (language === 'ar') return trade.nameAr || trade.nameFr;
  if (language === 'en') return trade.nameEn || trade.nameFr;
  return trade.nameFr;
}

// The value of a search param of the route (a tile opens "/providers?status=PENDING"), when it is one
// of `allowed`; otherwise null. A param can be missing, or a list when it is repeated.
export function pickParam<T extends string>(
  value: string | string[] | undefined,
  allowed: readonly T[],
): T | null {
  const first = Array.isArray(value) ? value[0] : value;
  return (allowed as readonly string[]).includes(first ?? '') ? (first as T) : null;
}
