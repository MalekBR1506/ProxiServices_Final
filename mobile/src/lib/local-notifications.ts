import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import i18n from '@/i18n';

import type { LocalAlert } from './notification-alerts';

// Local notifications: shown by the phone itself, while the app is open. They work in Expo Go. Remote
// push needs a development build and is out of scope (README.md).

const CHANNEL_ID = 'updates';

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
        name: i18n.t('alerts.channel'),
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
