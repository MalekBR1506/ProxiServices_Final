import type Feather from '@expo/vector-icons/Feather';

import i18n, { type AppLanguage } from '@/i18n';
import { currentLanguage, formatRelativeDate } from '@/lib/format';

// The flagged answers of the chatbot (docs/api-contract.md, "Chat flags"): types of the answer of
// GET /api/admin/chat-flags and the pure helpers of the screen. No React here, so everything is tested in
// __tests__/chat-flags.test.ts. The texts are in the dictionaries (group "admin.flags").

export type FlagReason = 'WRONG_TRADE' | 'WRONG_LANGUAGE' | 'RUDE' | 'OTHER';
export type FlagStatus = 'OPEN' | 'REVIEWED';

export type AdminChatFlag = {
  id: string;
  reason: FlagReason;
  comment: string | null;
  status: FlagStatus;
  adminNote: string | null;
  reviewedAt: string | null;
  // ISO date.
  createdAt: string;
  // Only an id and a name: no e-mail, no phone.
  user: { id: string; name: string };
  message: { id: string; conversationId: string; answer: string; question: string | null };
};

export type AdminChatFlagsPage = {
  items: AdminChatFlag[];
  page: number;
  limit: number;
  total: number;
  counts: Record<FlagStatus, number>;
};

// ---------- Filters ----------

export const FLAG_FILTERS = [
  { value: 'open', labelKey: 'admin.flags.filters.open', status: 'OPEN' },
  { value: 'reviewed', labelKey: 'admin.flags.filters.reviewed', status: 'REVIEWED' },
] as const;

export type FlagFilter = (typeof FLAG_FILTERS)[number]['value'];

export const FLAGS_PAGE_SIZE = 20;

export function flagsPath(filter: FlagFilter, page: number): string {
  const status = FLAG_FILTERS.find((entry) => entry.value === filter)?.status ?? 'OPEN';
  return `/api/admin/chat-flags?status=${status}&page=${page}&limit=${FLAGS_PAGE_SIZE}`;
}

export function reviewPath(id: string): string {
  return `/api/admin/chat-flags/${encodeURIComponent(id)}`;
}

export const REVIEW_BODY = { status: 'REVIEWED' } as const;

// ---------- Labels ----------

export type ReasonLook = {
  label: string;
  variant: 'warning' | 'critical' | 'neutral';
  icon: keyof typeof Feather.glyphMap;
};

// The safety label of a flag: a word and an icon, never the colour alone.
export function reasonLook(reason: string): ReasonLook {
  switch (reason) {
    case 'WRONG_TRADE':
      return { label: i18n.t('admin.flags.reasons.wrongTrade'), variant: 'warning', icon: 'tool' };
    case 'WRONG_LANGUAGE':
      return {
        label: i18n.t('admin.flags.reasons.wrongLanguage'),
        variant: 'warning',
        icon: 'globe',
      };
    case 'RUDE':
      return {
        label: i18n.t('admin.flags.reasons.rude'),
        variant: 'critical',
        icon: 'alert-triangle',
      };
    default:
      return { label: i18n.t('admin.flags.reasons.other'), variant: 'neutral', icon: 'flag' };
  }
}

// "Signalé par Karim": the name of the person, as text only (no link, no contact).
export function userLabel(user: { name: string }): string {
  const name = user.name.trim();
  return name === '' ? i18n.t('admin.flags.unknownUser') : i18n.t('admin.flags.by', { name });
}

// true when the text is mostly in Arabic letters: it is shown from right to left, whatever the app language.
export function isArabicText(text: string): boolean {
  const arabic = (text.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/g) ?? []).length;
  const latin = (text.match(/[A-Za-z\u00C0-\u024F]/g) ?? []).length;
  return arabic > latin;
}

// ---------- Masking ----------

const MASK = '•••';
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
// A phone number or any long number: 6 digits or more, with the usual spaces and dashes inside.
const LONG_NUMBER = /\+?\d(?:[\s.-]?\d){5,}/g;

// The text of a message for the admin: e-mail addresses and phone numbers are hidden, and the text is
// cut at `max` characters. The admin sees what the assistant said, not the contact details of a client.
export function maskText(text: string, max = 200): string {
  const masked = text.replace(EMAIL, MASK).replace(LONG_NUMBER, MASK).trim();
  return masked.length > max ? `${masked.slice(0, max).trimEnd()}…` : masked;
}

export function relativeFlagDate(
  iso: string,
  now: Date = new Date(),
  language: AppLanguage = currentLanguage(),
): string {
  return formatRelativeDate(iso, language, now);
}

export function flagSpoken(flag: AdminChatFlag, now: Date = new Date()): string {
  return [
    reasonLook(flag.reason).label,
    maskText(flag.message.answer, 120),
    userLabel(flag.user),
    relativeFlagDate(flag.createdAt, now),
  ].join(', ');
}

// ---------- Paging and changes ----------

export function appendFlags(shown: readonly AdminChatFlag[], next: readonly AdminChatFlag[]) {
  const ids = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !ids.has(item.id))];
}

export function hasMoreFlags(shown: number, total: number): boolean {
  return shown < total;
}

// The list after a flag was marked as seen: it leaves the "À voir" list, and only changes its status in
// the "Vus" list. The total and the counts follow.
export function afterReviewed(
  list: { items: AdminChatFlag[]; total: number; counts: Record<FlagStatus, number> },
  id: string,
  filter: FlagFilter,
): { items: AdminChatFlag[]; total: number; counts: Record<FlagStatus, number> } {
  const target = list.items.find((item) => item.id === id);
  if (!target || target.status === 'REVIEWED') return list;
  const counts = {
    OPEN: Math.max(0, list.counts.OPEN - 1),
    REVIEWED: list.counts.REVIEWED + 1,
  };
  if (filter === 'open') {
    return {
      items: list.items.filter((item) => item.id !== id),
      total: Math.max(0, list.total - 1),
      counts,
    };
  }
  return {
    items: list.items.map((item) =>
      item.id === id ? { ...item, status: 'REVIEWED' as const } : item,
    ),
    total: list.total,
    counts,
  };
}

export type FlagsView = 'loading' | 'error' | 'empty' | 'data';

export function flagsView(
  status: 'loading' | 'ready' | 'error',
  items: readonly AdminChatFlag[],
): FlagsView {
  if (status === 'loading') return 'loading';
  if (status === 'error') return 'error';
  return items.length === 0 ? 'empty' : 'data';
}

// The message of a failed "Marquer comme vu", from the code of the ApiError.
export function reviewErrorMessage(code: string): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return i18n.t('admin.flags.reviewErrors.network');
    case 'NOT_FOUND':
      return i18n.t('admin.flags.reviewErrors.notFound');
    default:
      return i18n.t('admin.flags.reviewErrors.generic');
  }
}

// 409 INVALID_TRANSITION: another admin already marked it. For the screen it is a success.
export function isAlreadyReviewed(code: string): boolean {
  return code === 'INVALID_TRANSITION';
}
