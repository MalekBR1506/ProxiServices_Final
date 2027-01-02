import { useCallback, useState } from 'react';

import { useApiGet } from '@/lib/useApi';

import {
  saveSetting,
  SETTINGS_PATH,
  type NotificationSettings,
  type SettingKey,
  type SettingsAnswer,
} from './settings';

// The switches of the logged-in user. Every hook is called on its own line (React Compiler).
export function useNotificationSettings() {
  const { data, error, loading, refresh } = useApiGet<SettingsAnswer>(SETTINGS_PATH);
  // What the user changed since the screen opened.
  const [changes, setChanges] = useState<Partial<NotificationSettings>>({});
  // The switches being saved: they wait for the answer before another change.
  const [saving, setSaving] = useState<readonly SettingKey[]>([]);

  const settings = data ? { ...data.settings, ...changes } : null;

  const change = useCallback(async (key: SettingKey, value: boolean) => {
    setSaving((keys) => [...keys, key]);
    const saved = await saveSetting(key, value, (changed, shown) =>
      setChanges((previous) => ({ ...previous, [changed]: shown })),
    );
    setSaving((keys) => keys.filter((other) => other !== key));
    return saved;
  }, []);

  return { settings, error, loading, refresh, saving, change };
}
