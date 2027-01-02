import { prisma } from '@/lib/prisma';
import type { NotificationSettingsPatch } from '@/lib/validation/notification';

// The notification switches of one user (docs/api-contract.md, "Notification settings"). Warnings,
// suspensions and report updates have no switch.

export type NotificationSettings = {
  messages: boolean;
  bookingUpdates: boolean;
  reminders: boolean;
  tips: boolean;
};

const select = {
  notifyMessages: true,
  notifyBookingUpdates: true,
  notifyReminders: true,
  notifyTips: true,
} as const;

type Row = Record<keyof typeof select, boolean>;

const toSettings = (row: Row): NotificationSettings => ({
  messages: row.notifyMessages,
  bookingUpdates: row.notifyBookingUpdates,
  reminders: row.notifyReminders,
  tips: row.notifyTips,
});

export async function getNotificationSettings(userId: string): Promise<NotificationSettings> {
  return toSettings(await prisma.user.findUniqueOrThrow({ where: { id: userId }, select }));
}

// Only the switches that are given change.
export async function updateNotificationSettings(
  userId: string,
  patch: NotificationSettingsPatch,
): Promise<NotificationSettings> {
  const row = await prisma.user.update({
    where: { id: userId },
    data: {
      notifyMessages: patch.messages,
      notifyBookingUpdates: patch.bookingUpdates,
      notifyReminders: patch.reminders,
      notifyTips: patch.tips,
    },
    select,
  });
  return toSettings(row);
}
