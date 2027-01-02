import { api } from '@/lib/api';
import { refreshRemindersOfSession } from '@/lib/reminder-sync';

// The notification switches (docs/api-contract.md, "Notification settings").

export const SETTINGS_PATH = '/api/me/notification-settings';

// In the order of the screen.
export const SETTING_KEYS = ['messages', 'bookingUpdates', 'reminders', 'tips'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

// Saved by the server, but nothing sends them yet: the screen shows "Bientôt" and no switch.
export const COMING_SOON_KEYS: readonly SettingKey[] = ['tips'];

export type NotificationSettings = Record<SettingKey, boolean>;
export type SettingsAnswer = { settings: NotificationSettings };

// Shows the new value at once, then saves it. A failure puts the old value back and answers false.
export async function saveSetting(
  key: SettingKey,
  value: boolean,
  show: (key: SettingKey, value: boolean) => void,
): Promise<boolean> {
  show(key, value);
  try {
    await api.patch(SETTINGS_PATH, { [key]: value });
    if (key === 'reminders') void refreshRemindersOfSession();
    return true;
  } catch {
    show(key, !value);
    return false;
  }
}
