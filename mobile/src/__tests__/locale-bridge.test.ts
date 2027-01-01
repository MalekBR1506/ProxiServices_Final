import i18n, { setLanguage } from '@/i18n';
import { getAppLocale } from '@/lib/locale';

// The bridge between the language picker (i18n) and getAppLocale(), which the screens that keep
// their texts per language read.

describe('getAppLocale follows the language picker', () => {
  afterEach(async () => {
    await i18n.changeLanguage('fr');
  });

  it('returns the language chosen in the picker', async () => {
    await setLanguage('en');
    expect(getAppLocale()).toBe('en');
    await setLanguage('ar');
    expect(getAppLocale()).toBe('ar');
    await setLanguage('fr');
    expect(getAppLocale()).toBe('fr');
  });
});
