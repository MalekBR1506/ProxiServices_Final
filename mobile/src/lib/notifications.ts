import type Feather from '@expo/vector-icons/Feather';
import type { Href } from 'expo-router';

import { bookingDetailHref } from './booking-detail';

// The in-app notifications (docs/api-contract.md, "Notifications"): types of the answers of
// GET /api/notifications and PATCH /api/notifications/{id}/read, and the pure helpers of the screen and
// of the tab badge. No React here, so everything is tested in __tests__/notifications.test.ts. The
// texts are French for now: they move to i18n when it is added.

export type AppNotification = {
  id: string;
  // BOOKING_REQUESTED, BOOKING_ACCEPTED... (see KNOWN_TYPES). A type added by the server after this
  // version of the app still shows, with the French `title` of the server.
  type: string;
  // French fallback text written by the server.
  title: string;
  body: string;
  // { bookingId } for the booking and review events, plus { providerId } for a review.
  data: { bookingId?: string; providerId?: string } | null;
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

const KNOWN_TYPES: Record<string, TypeLook> = {
  BOOKING_REQUESTED: { title: 'Nouvelle demande', icon: 'inbox' },
  BOOKING_ACCEPTED: { title: 'Réservation acceptée', icon: 'check-circle' },
  BOOKING_DECLINED: { title: 'Réservation refusée', icon: 'x-circle' },
  BOOKING_STARTED: { title: 'Intervention commencée', icon: 'play-circle' },
  BOOKING_COMPLETED: { title: 'Intervention terminée', icon: 'check' },
  BOOKING_CANCELLED: { title: 'Réservation annulée', icon: 'slash' },
  BOOKING_EXPIRED: { title: 'Demande expirée', icon: 'clock' },
  REVIEW_RECEIVED: { title: 'Nouvel avis', icon: 'star' },
  MESSAGE_RECEIVED: { title: 'Nouveau message', icon: 'message-circle' },
};

export function describeNotification(item: Pick<AppNotification, 'type' | 'title'>): TypeLook {
  return (
    (Object.prototype.hasOwnProperty.call(KNOWN_TYPES, item.type)
      ? KNOWN_TYPES[item.type]
      : undefined) ?? { title: item.title, icon: 'bell' }
  );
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

// The screen a tap opens: the chat for a new message, the profile of the provider for a new review,
// else the booking (the same screen for the client and for the provider). null when the notification
// is about nothing.
export function notificationHref(item: Pick<AppNotification, 'type' | 'data'>): Href | null {
  const bookingId = notificationBookingId(item);
  if (item.type === 'MESSAGE_RECEIVED') {
    return bookingId === null ? null : { pathname: '/chat/[bookingId]', params: { bookingId } };
  }
  const providerId = item.data?.providerId;
  if (item.type === 'REVIEW_RECEIVED' && typeof providerId === 'string' && providerId !== '') {
    return { pathname: '/provider/[id]', params: { id: providerId } };
  }
  return bookingId === null ? null : bookingDetailHref(bookingId);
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
export function rowAccessibilityLabel(item: AppNotification, when: string): string {
  const { title } = describeNotification(item);
  return `${isUnread(item) ? 'Non lue. ' : ''}${title}. ${item.body}. ${when}`;
}
