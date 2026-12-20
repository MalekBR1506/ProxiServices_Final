import { api } from '@/lib/api';

// The notification switches (docs/api-contract.md, "Notification settings").

export const SETTINGS_PATH = '/api/me/notification-settings';

// In the order of the screen.
export const SETTING_KEYS = ['messages', 'bookingUpdates', 'reminders', 'tips'] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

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
    return true;
  } catch {
    show(key, !value);
    return false;
  }
}
