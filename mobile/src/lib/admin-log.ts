import type Feather from '@expo/vector-icons/Feather';

import i18n, { type AppLanguage } from '@/i18n';
import { currentLanguage, formatRelativeDate } from '@/lib/format';

// The history of the admin actions (docs/api-contract.md, "Admin log"): types of the answer of
// GET /api/admin/log and the pure helpers of the screen (labels, badges, dates, paging). No React here,
// so everything is tested in __tests__/admin-log.test.ts. The texts are in the dictionaries
// (group "admin.history") and the dates come from lib/format.ts.

export type AdminActionType =
  'PROVIDER_APPROVED' | 'PROVIDER_SUSPENDED' | 'REPORT_STATUS_CHANGED' | 'CHAT_FLAG_REVIEWED';

export type AdminTargetType = 'PROVIDER' | 'REPORT' | 'CHAT_MESSAGE';

export type AdminLogItem = {
  id: string;
  action: AdminActionType;
  targetType: AdminTargetType;
  targetId: string;
  note: string | null;
  // ISO date.
  createdAt: string;
  admin: { id: string; name: string };
  // The name of the provider for a PROVIDER target; null for the other targets or a deleted provider.
  targetName: string | null;
};

export type AdminLogPage = {
  items: AdminLogItem[];
  page: number;
  limit: number;
  total: number;
};

// ---------- Filters ----------

export const LOG_FILTERS = [
  { value: 'all', labelKey: 'admin.history.filters.all', targetType: undefined },
  { value: 'providers', labelKey: 'admin.history.filters.providers', targetType: 'PROVIDER' },
  { value: 'reports', labelKey: 'admin.history.filters.reports', targetType: 'REPORT' },
  { value: 'chatbot', labelKey: 'admin.history.filters.chatbot', targetType: 'CHAT_MESSAGE' },
] as const;

export type LogFilter = (typeof LOG_FILTERS)[number]['value'];

export const LOG_PAGE_SIZE = 20;

// The path of one page of the log for a filter.
export function logPath(filter: LogFilter, page: number): string {
  const targetType = LOG_FILTERS.find((entry) => entry.value === filter)?.targetType;
  const query = [`page=${page}`, `limit=${LOG_PAGE_SIZE}`];
  if (targetType) query.push(`targetType=${targetType}`);
  return `/api/admin/log?${query.join('&')}`;
}

// ---------- Action → label and badge ----------

export type ActionLook = {
  label: string;
  variant: 'good' | 'critical' | 'neutral';
  icon: keyof typeof Feather.glyphMap;
};

// Approved = good, suspended = critical: each badge also has an icon and a word, so the colour is
// never the only signal. The other actions are neutral until their screens exist (I18, M20).
export function describeAction(action: string): ActionLook {
  switch (action) {
    case 'PROVIDER_APPROVED':
      return {
        label: i18n.t('admin.history.actions.approved'),
        variant: 'good',
        icon: 'check-circle',
      };
    case 'PROVIDER_SUSPENDED':
      return {
        label: i18n.t('admin.history.actions.suspended'),
        variant: 'critical',
        icon: 'x-circle',
      };
    case 'REPORT_STATUS_CHANGED':
      return {
        label: i18n.t('admin.history.actions.reportHandled'),
        variant: 'neutral',
        icon: 'flag',
      };
    case 'CHAT_FLAG_REVIEWED':
      return {
        label: i18n.t('admin.history.actions.messageReviewed'),
        variant: 'neutral',
        icon: 'message-circle',
      };
    default:
      // An action added by the server after this version of the app.
      return { label: i18n.t('admin.history.actions.other'), variant: 'neutral', icon: 'activity' };
  }
}

// What the admin acted on: the name of the provider, or a generic name for the other targets.
export function targetLabel(item: Pick<AdminLogItem, 'targetType' | 'targetName'>): string {
  switch (item.targetType) {
    case 'PROVIDER':
      return item.targetName ?? i18n.t('admin.history.targets.providerDeleted');
    case 'REPORT':
      return i18n.t('admin.history.targets.report');
    case 'CHAT_MESSAGE':
      return i18n.t('admin.history.targets.chatMessage');
    default:
      return i18n.t('admin.history.targets.other');
  }
}

// ---------- Relative date ----------

// "just now", "5 min ago", "yesterday", "4 Dec": see formatRelativeDate (lib/format.ts), in the
// current language unless one is given.
export function relativeDate(
  iso: string,
  now: Date = new Date(),
  language: AppLanguage = currentLanguage(),
): string {
  return formatRelativeDate(iso, language, now);
}

// ---------- Paging ----------

// Adds a page after the rows already shown, without a duplicate: if an action is written while the
// admin scrolls, the next page can start with a row that was already shown.
export function appendItems(shown: readonly AdminLogItem[], next: readonly AdminLogItem[]) {
  const ids = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !ids.has(item.id))];
}

export function hasMore(shown: number, total: number): boolean {
  return shown < total;
}

// The message of a failed load, in the current language, from the code of the ApiError.
export function loadErrorMessage(code: string): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return i18n.t('admin.history.loadErrors.network');
    case 'FORBIDDEN':
      return i18n.t('admin.history.loadErrors.forbidden');
    default:
      return i18n.t('admin.history.loadErrors.generic');
  }
}

// The message of a failed load when it is NOT the shared one (lib/error-messages.ts). An admin who
// lost the right to see the history gets its own sentence (in the current language); every other code
// (network, server...) has undefined here, so ErrorState uses the shared text of the code.
export function historyErrorMessage(code: string): string | undefined {
  return code === 'FORBIDDEN' ? i18n.t('admin.history.loadErrors.forbidden') : undefined;
}
