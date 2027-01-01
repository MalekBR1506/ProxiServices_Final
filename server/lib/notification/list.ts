import { prisma } from '@/lib/prisma';
import {
  NOTIFICATIONS_DEFAULT_LIMIT,
  type ListNotificationsQuery,
} from '@/lib/validation/notification';

import { notificationSelect, serializeNotification, type NotificationObject } from './serialize';

// Listing the notifications of the caller (docs/api-contract.md, "List my notifications").

export type NotificationsPage = {
  items: NotificationObject[];
  page: number;
  limit: number;
  total: number;
  // All the unread notifications of the caller, not only those of this page.
  unreadCount: number;
};

// Newest first. The id keeps the order stable, so a notification can not appear on two pages (or on
// none) when several were created at the same moment.
export async function listNotifications(
  userId: string,
  query: ListNotificationsQuery,
): Promise<NotificationsPage> {
  const page = query.page ?? 1;
  const limit = query.limit ?? NOTIFICATIONS_DEFAULT_LIMIT;

  // The page, the total and the unread count come from the same transaction.
  const [rows, total, unreadCount] = await prisma.$transaction([
    prisma.notification.findMany({
      where: { userId },
      select: notificationSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where: { userId } }),
    prisma.notification.count({ where: { userId, readAt: null } }),
  ]);

  return { items: rows.map(serializeNotification), page, limit, total, unreadCount };
}
