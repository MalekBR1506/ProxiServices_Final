import { api } from '@/lib/api';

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
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const isCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

function isWeek(value: unknown): value is WeekCount {
  return (
    isRecord(value) &&
    typeof value.weekStart === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.weekStart) &&
    isCount(value.count)
  );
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

export async function fetchAdminStats(signal?: AbortSignal): Promise<AdminStats> {
  const body = await api.get<{ stats?: unknown }>('/api/admin/stats', { signal });
  if (!isRecord(body) || !isAdminStats(body.stats)) {
    throw new Error('Unexpected answer of GET /api/admin/stats');
  }
  return body.stats;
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
