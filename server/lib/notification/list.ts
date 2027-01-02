import { prisma } from '@/lib/prisma';
import {
  NOTIFICATIONS_DEFAULT_LIMIT,
  type ListNotificationsQuery,
} from '@/lib/validation/notification';

import { categoryWhere, pinnedWhere, unreadByCategory, type UnreadByCategory } from './categories';
import { notificationSelect, serializeNotification, type NotificationObject } from './serialize';

// Listing the notifications of the caller (docs/api-contract.md, "List my notifications").

export type NotificationsPage = {
  items: NotificationObject[];
  page: number;
  limit: number;
  total: number;
  // All the unread notifications of the caller, not only those of this page.
  unreadCount: number;
  // The unread ones of each category (never the messages), whatever `category` asks.
  unreadByCategory: UnreadByCategory;
  // With `category` all or account: the unread warnings and suspensions, to show first. Else empty.
  pinned: NotificationObject[];
};

// The most warnings shown first.
const PINNED_MAX = 20;

// Newest first. The id keeps the order stable, so a notification can not appear on two pages (or on
// none) when several were created at the same moment.
export async function listNotifications(
  userId: string,
  query: ListNotificationsQuery,
): Promise<NotificationsPage> {
  const page = query.page ?? 1;
  const limit = query.limit ?? NOTIFICATIONS_DEFAULT_LIMIT;

  const filter = query.category ? categoryWhere(query.category) : {};
  const withPinned = query.category === 'all' || query.category === 'account';

  // The page, the total and the counts come from the same transaction.
  const [rows, total, unreadCount, unreadTypes, pinned] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId, ...filter },
      select: notificationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where: { userId, ...filter } }),
    prisma.notification.count({ where: { userId, readAt: null } }),
    prisma.notification.groupBy({
      by: ['type'],
      where: { userId, readAt: null },
      _count: { _all: true },
      orderBy: { type: 'asc' },
    }),
    prisma.notification.findMany({
      where: withPinned ? { userId, readAt: null, ...pinnedWhere } : { id: { in: [] } },
      select: notificationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: PINNED_MAX,
    }),
  ]);

  return {
    items: rows.map(serializeNotification),
    page,
    limit,
    total,
    unreadCount,
    unreadByCategory: unreadByCategory(unreadTypes),
    pinned: pinned.map(serializeNotification),
  };
}
