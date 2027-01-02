import type Feather from '@expo/vector-icons/Feather';

import i18n from '@/i18n';

// The in-app notifications (docs/api-contract.md, "Notifications"): types of the answers of
// GET /api/notifications and PATCH /api/notifications/{id}/read, and the pure helpers of the screen and
// of the tab badge. No React here, so everything is tested in __tests__/notifications.test.ts. The
// texts come from the dictionaries (group "notifications"): the server sends a key and values, see
// `notificationTexts`.

export type AppNotification = {
  id: string;
  // BOOKING_REQUESTED, BOOKING_ACCEPTED... (see KNOWN_TYPES). A type added by the server after this
  // version of the app still shows, with the French `title` of the server.
  type: string;
  // French text written by the server, kept for one release. Only used when the app has no text for
  // this notification (an old row, or a type added after this version of the app).
  title: string;
  body: string;
  // { bookingId } for the booking and review events. `key` and `params`: the dictionary key of the text
  // ("notifications.BOOKING_ACCEPTED") and the values put in it (names, rating).
  data: {
    bookingId?: string;
    key?: string;
    params?: Record<string, string | number>;
  } | null;
  // ISO date, or null while the notification is unread.
  readAt: string | null;
  createdAt: string;
};

export type NotificationsPage = {
  items: AppNotification[];
  page: number;
  limit: number;
  total: number;
  // All the unread notifications of the user, not only those of this page.
  unreadCount: number;
};

export const NOTIFICATIONS_PAGE_SIZE = 20;

// One page of the list.
export function notificationsPath(page: number): string {
  return `/api/notifications?page=${page}&limit=${NOTIFICATIONS_PAGE_SIZE}`;
}

export function readPath(id: string): string {
  return `/api/notifications/${encodeURIComponent(id)}/read`;
}

// POST: marks every unread notification of the user as read.
export const READ_ALL_PATH = '/api/notifications/read-all';

// ---------- Type -> look ----------

type TypeLook = { title: string; icon: keyof typeof Feather.glyphMap };

// The icon of each type the app knows. Its title is in the dictionaries (`notifications.<TYPE>.title`).
const TYPE_ICONS: Record<string, keyof typeof Feather.glyphMap> = {
  BOOKING_REQUESTED: 'inbox',
  BOOKING_ACCEPTED: 'check-circle',
  BOOKING_DECLINED: 'x-circle',
  BOOKING_STARTED: 'play-circle',
  BOOKING_COMPLETED: 'check',
  BOOKING_CANCELLED: 'slash',
  BOOKING_EXPIRED: 'clock',
  REVIEW_RECEIVED: 'star',
  MESSAGE_RECEIVED: 'message-circle',
};

export type Translate = (key: string, values?: Record<string, unknown>) => string;
type TextSource = Pick<AppNotification, 'type' | 'title'> &
  Partial<Pick<AppNotification, 'body' | 'data'>>;

// The title and the body to show, in the language of the app. The server sends the key of the text and
// its values (`data.key`, `data.params`): the dictionaries hold `<key>.title` and `<key>.body`. Without
// a key (a notification from before this change) the title comes from the type, and the body is the
// French text of the server. An unknown type shows the text of the server as it is. `t` is the `t` of
// `useTranslation()` in a component, so the text follows a change of language.
export function notificationTexts(
  item: TextSource,
  t: Translate = (key, values) => i18n.t(key, values ?? {}),
): { title: string; body: string } {
  const key = item.data?.key;
  if (typeof key === 'string' && i18n.exists(`${key}.title`) && i18n.exists(`${key}.body`)) {
    const params = item.data?.params ?? {};
    return { title: t(`${key}.title`, params), body: t(`${key}.body`, params) };
  }
  const known = Object.prototype.hasOwnProperty.call(TYPE_ICONS, item.type);
  if (known && i18n.exists(`notifications.${item.type}.title`)) {
    return { title: t(`notifications.${item.type}.title`), body: item.body ?? '' };
  }
  return { title: item.title, body: item.body ?? '' };
}

export function describeNotification(item: TextSource, t?: Translate): TypeLook {
  const icon = Object.prototype.hasOwnProperty.call(TYPE_ICONS, item.type)
    ? TYPE_ICONS[item.type]
    : 'bell';
  return { title: notificationTexts(item, t).title, icon };
}

export function isUnread(item: Pick<AppNotification, 'readAt'>): boolean {
  return item.readAt === null;
}

// ---------- Where a tap goes ----------

// The booking a notification is about, or null.
export function notificationBookingId(item: Pick<AppNotification, 'data'>): string | null {
  const id = item.data?.bookingId;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

// The screen a tap opens: the chat for a new message. null for the others: a tap only marks them as
// read (opening the booking belongs to I11).
export function notificationHref(item: Pick<AppNotification, 'type' | 'data'>) {
  const bookingId = notificationBookingId(item);
  if (item.type !== 'MESSAGE_RECEIVED' || !bookingId) return null;
  return { pathname: '/chat/[bookingId]' as const, params: { bookingId } };
}

// ---------- The tab badge ----------

const BADGE_MAX = 99;

// The number on the tab, or null when there is nothing to show.
export function badgeLabel(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  const whole = Math.floor(count);
  return whole > BADGE_MAX ? `${BADGE_MAX}+` : String(whole);
}

// What a screen reader says for the tab.
export function tabAccessibilityLabel(title: string, count: number): string {
  if (!Number.isFinite(count) || count < 1) return title;
  const whole = Math.floor(count);
  return `${title}, ${whole} ${whole === 1 ? 'non lue' : 'non lues'}`;
}

// ---------- The list ----------

// The list with one notification marked as read (the first `readAt` is kept).
export function markReadLocally(
  items: readonly AppNotification[],
  id: string,
  readAt: string,
): AppNotification[] {
  return items.map((item) => (item.id === id && item.readAt === null ? { ...item, readAt } : item));
}

// The list with every notification marked as read (the ones already read keep their `readAt`).
export function markAllReadLocally(
  items: readonly AppNotification[],
  readAt: string,
): AppNotification[] {
  return items.map((item) => (item.readAt === null ? { ...item, readAt } : item));
}

// The list with the given notifications unread again (when the server refused "mark all").
export function restoreUnread(
  items: readonly AppNotification[],
  ids: ReadonlySet<string>,
): AppNotification[] {
  return items.map((item) => (ids.has(item.id) ? { ...item, readAt: null } : item));
}

// The list with one notification put back as it was (when the server refused the change).
export function restoreReadAt(
  items: readonly AppNotification[],
  id: string,
  readAt: string | null,
): AppNotification[] {
  return items.map((item) => (item.id === id ? { ...item, readAt } : item));
}

// Adds a page after the rows already shown, without a duplicate: if a notification arrives while the
// user scrolls, the next page can start with a row that was already shown.
export function appendItems(
  shown: readonly AppNotification[],
  next: readonly AppNotification[],
): AppNotification[] {
  const seen = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !seen.has(item.id))];
}

export function hasMore(shownCount: number, total: number): boolean {
  return shownCount < total;
}

// The line a screen reader reads for a row.
export function rowAccessibilityLabel(
  item: AppNotification,
  when: string,
  t: Translate = (key, values) => i18n.t(key, values ?? {}),
): string {
  const { title, body } = notificationTexts(item, t);
  return `${isUnread(item) ? `${t('notifications.unread')}. ` : ''}${title}. ${body}. ${when}`;
}
