import { COMING_SOON_KEYS, saveSetting, SETTING_KEYS } from '@/components/notifications/settings';
import { settingsStringsByLocale } from '@/components/notifications/settingsStrings';
import { api } from '@/lib/api';

afterEach(() => {
  jest.restoreAllMocks();
});

describe('saving a notification setting', () => {
  it('shows the new value at once and sends only that switch', async () => {
    const patch = jest.spyOn(api, 'patch').mockResolvedValue({});
    const show = jest.fn();

    await expect(saveSetting('bookingUpdates', false, show)).resolves.toBe(true);

    expect(patch).toHaveBeenCalledWith('/api/me/notification-settings', { bookingUpdates: false });
    expect(show.mock.calls).toEqual([['bookingUpdates', false]]);
  });

  it('puts the old value back when the save fails', async () => {
    jest.spyOn(api, 'patch').mockRejectedValue(new Error('offline'));
    const show = jest.fn();

    await expect(saveSetting('tips', true, show)).resolves.toBe(false);

    expect(show.mock.calls).toEqual([
      ['tips', true],
      ['tips', false],
    ]);
  });
});

describe('the texts of the screen', () => {
  it.each(['fr', 'ar', 'en'] as const)('has every switch in %s', (locale) => {
    const strings = settingsStringsByLocale[locale];
    for (const key of SETTING_KEYS) {
      expect(strings.items[key].title).not.toBe('');
      expect(strings.items[key].description).not.toBe('');
    }
    expect(strings.alwaysSent).not.toBe('');
  });
});

describe('the settings that do nothing yet', () => {
  it('are the tips, and only them (the reminders work since #136)', () => {
    expect(COMING_SOON_KEYS).toEqual(['tips']);
    for (const key of COMING_SOON_KEYS) expect(SETTING_KEYS).toContain(key);
  });
});
