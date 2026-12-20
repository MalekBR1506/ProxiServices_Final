import { prisma } from '@/lib/prisma';

import { notificationSelect, serializeNotification, type NotificationObject } from './serialize';

// Marking one notification as read (docs/api-contract.md, "Mark one as read").

// null when the notification does not exist or is not the caller's (the same answer for both). The
// update only touches a notification that is still unread, so calling it again keeps the first
// `readAt`.
export async function markNotificationRead(
  userId: string,
  id: string,
): Promise<NotificationObject | null> {
  return prisma.$transaction(async (tx) => {
    await tx.notification.updateMany({
      where: { id, userId, readAt: null },
      data: { readAt: new Date() },
    });
    const row = await tx.notification.findFirst({
      where: { id, userId },
      select: notificationSelect,
    });
    return row ? serializeNotification(row) : null;
  });
}

// Marks every unread notification of the caller as read (docs/api-contract.md, "Mark all as read").
// The ones already read keep their `readAt`. Answers how many were unread.
export async function markAllNotificationsRead(userId: string): Promise<number> {
  const { count } = await prisma.notification.updateMany({
    where: { userId, readAt: null },
    data: { readAt: new Date() },
  });
  return count;
}
