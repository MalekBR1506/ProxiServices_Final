import i18n, { type AppLanguage } from '@/i18n';
import { currentLanguage, formatRelativeDate } from '@/lib/format';

// The unmet needs (docs/api-contract.md, "Admin needs"): types of the answer of GET /api/admin/needs
// and the pure helpers of the screen. No React here, so everything is tested in
// __tests__/needs.test.ts. The texts are in the dictionaries (group "admin.needs").

export const NEEDS_PATH = '/api/admin/needs';

export type NeedStatus = 'OPEN' | 'COVERED';

export type NeedGroup = {
  keyword: string;
  // Up to 2 texts of the clients, as written, the most recent first.
  samples: string[];
  count: number;
  openCount: number;
  status: NeedStatus;
  governorates: { name: string; count: number }[];
  // ISO date.
  lastAskedAt: string;
};

export type NeedsAnswer = { items: NeedGroup[] };

// What the screen shows: 'loading' (skeleton), 'error', 'empty' (no need yet) or 'data'.
export type NeedsView = 'loading' | 'error' | 'empty' | 'data';

export function needsView(
  status: 'loading' | 'ready' | 'error',
  items: readonly NeedGroup[],
): NeedsView {
  if (status === 'loading') return 'loading';
  if (status === 'error') return 'error';
  return items.length === 0 ? 'empty' : 'data';
}

// Pending groups first, the most asked first (the server already sorts like this; the screen does not
// trust the order, so a changed server cannot hide the open needs under the covered ones).
export function sortGroups(groups: readonly NeedGroup[]): NeedGroup[] {
  const rank = (group: NeedGroup) => (group.status === 'OPEN' ? 0 : 1);
  return [...groups].sort(
    (a, b) =>
      rank(a) - rank(b) ||
      b.openCount - a.openCount ||
      b.count - a.count ||
      a.keyword.localeCompare(b.keyword),
  );
}

export function openGroupCount(groups: readonly NeedGroup[]): number {
  return groups.filter((group) => group.status === 'OPEN').length;
}

export function statusLook(status: NeedStatus): {
  label: string;
  variant: 'warning' | 'good';
  icon: 'clock' | 'check-circle';
} {
  return status === 'OPEN'
    ? { label: i18n.t('admin.needs.status.open'), variant: 'warning', icon: 'clock' }
    : { label: i18n.t('admin.needs.status.covered'), variant: 'good', icon: 'check-circle' };
}

// "Demandes : 12"
export function countLabel(count: number): string {
  return i18n.t('admin.needs.count', { n: count });
}

// "Tunis (3), Ariana (1)", at most 3 places, then "+2".
export function governoratesLabel(
  places: readonly { name: string; count: number }[],
  max = 3,
): string {
  if (places.length === 0) return i18n.t('admin.needs.noPlace');
  const shown = places.slice(0, max).map((place) => `${place.name} (${place.count})`);
  const hidden = places.length - shown.length;
  return hidden > 0 ? `${shown.join(', ')} +${hidden}` : shown.join(', ');
}

export function relativeAsked(
  iso: string,
  now: Date = new Date(),
  language: AppLanguage = currentLanguage(),
): string {
  return formatRelativeDate(iso, language, now);
}

// The whole row as one sentence for a screen reader.
export function needSpoken(group: NeedGroup, now: Date = new Date()): string {
  return [
    group.keyword,
    statusLook(group.status).label,
    countLabel(group.count),
    governoratesLabel(group.governorates),
    relativeAsked(group.lastAskedAt, now),
  ].join(', ');
}
