import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import type { LocalAlert } from './notification-alerts';
import { diffReminders, isReminderIdentifier, type PlannedReminder } from './reminders';

// Local notifications: shown by the phone itself, while the app is open. They work in Expo Go. Remote
// push needs a development build and is out of scope (README.md).

const CHANNEL_ID = 'updates';
const REMINDERS_CHANNEL_ID = 'reminders';

// Without a handler the phone does not show a notification while the app is in front.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

// Creates the Android channel (needed before Android 13 shows its permission question) and asks for
// the permission if it can still be asked. A refusal is fine: the tab badge and the list still work.
export async function prepareLocalNotifications(): Promise<void> {
  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Réservations et avis',
        importance: AndroidImportance.HIGH,
      });
      await Notifications.setNotificationChannelAsync(REMINDERS_CHANNEL_ID, {
        name: 'Rappels',
        importance: AndroidImportance.HIGH,
      });
    }
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted && current.canAskAgain) await Notifications.requestPermissionsAsync();
  } catch {
    // A phone that can not show notifications must not break the app.
  }
}

// Shows each alert now. Does nothing without the permission.
export async function showLocalNotifications(alerts: readonly LocalAlert[]): Promise<void> {
  try {
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return;
    for (const content of alerts) {
      await Notifications.scheduleNotificationAsync({
        content,
        // Both mean "now"; on Android the channel is named.
        trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
      });
    }
  } catch {
    // Same as above: the notification is still in the list.
  }
}

// Puts the reminders of a plan on the phone (M26): cancels the ones that are not wanted any more, adds the
// missing ones, leaves the others alone. Does nothing without the permission. Never throws.
export async function syncReminders(planned: readonly PlannedReminder[]): Promise<void> {
  try {
    const { granted } = await Notifications.getPermissionsAsync();
    if (!granted) return;
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const { toCancel, toSchedule } = diffReminders(
      planned,
      scheduled.map(({ identifier }) => identifier),
    );
    for (const identifier of toCancel) {
      await Notifications.cancelScheduledNotificationAsync(identifier);
    }
    for (const reminder of toSchedule) {
      await Notifications.scheduleNotificationAsync({
        identifier: reminder.identifier,
        content: {
          title: reminder.title,
          body: reminder.body,
          data: { bookingId: reminder.bookingId },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: reminder.at,
          ...(Platform.OS === 'android' ? { channelId: REMINDERS_CHANNEL_ID } : {}),
        },
      });
    }
  } catch {
    // A phone that can not schedule must not break the app: the reminders are a bonus.
  }
}

// Removes every reminder (after a logout: the next person must not get the reminders of this one).
export async function cancelAllReminders(): Promise<void> {
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    for (const { identifier } of scheduled) {
      if (isReminderIdentifier(identifier)) {
        await Notifications.cancelScheduledNotificationAsync(identifier);
      }
    }
  } catch {
    // Nothing to do.
  }
}
