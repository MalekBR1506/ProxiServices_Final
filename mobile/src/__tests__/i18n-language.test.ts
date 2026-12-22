import AsyncStorage from '@react-native-async-storage/async-storage';

import { tabsFor } from '@/components/navigation/tabs';
import i18n, {
  applySavedLanguage,
  createI18n,
  LANGUAGE_NAMES,
  LANGUAGES,
  setLanguage,
} from '@/i18n';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { LANGUAGE_KEY, parseSavedLanguage, readSavedLanguage, saveLanguage } from '@/i18n/storage';

// AsyncStorage replaced by a small in-memory store, so the tests need no phone.
const mockStore = new Map<string, string>();
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: jest.fn(async (key: string) => mockStore.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      mockStore.set(key, value);
    }),
  },
}));
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'fr' }] }));

const storage = AsyncStorage as unknown as {
  getItem: jest.Mock;
  setItem: jest.Mock;
};

beforeEach(async () => {
  mockStore.clear();
  storage.getItem.mockClear();
  storage.setItem.mockClear();
  await i18n.changeLanguage('fr');
});

describe('the saved language', () => {
  it('is saved under one key and read back', async () => {
    await expect(saveLanguage('en')).resolves.toBe(true);

    expect(mockStore.get(LANGUAGE_KEY)).toBe('en');
    await expect(readSavedLanguage()).resolves.toBe('en');
  });

  it('is null when nothing was saved', async () => {
    await expect(readSavedLanguage()).resolves.toBeNull();
  });

  it('accepts only fr, ar and en: any other saved value is ignored', async () => {
    for (const bad of ['de', 'EN', '', ' fr', 'fr-FR', '{"a":1}', 'undefined', 'null']) {
      mockStore.set(LANGUAGE_KEY, bad);
      await expect(readSavedLanguage()).resolves.toBeNull();
    }
    expect(parseSavedLanguage(42)).toBeNull();
    expect(parseSavedLanguage(null)).toBeNull();
    expect(parseSavedLanguage(undefined)).toBeNull();
    expect(parseSavedLanguage({})).toBeNull();
    for (const language of LANGUAGES) expect(parseSavedLanguage(language)).toBe(language);
  });

  it('does not crash when the storage can not be read or written', async () => {
    storage.getItem.mockRejectedValueOnce(new Error('disk'));
    await expect(readSavedLanguage()).resolves.toBeNull();

    storage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(saveLanguage('ar')).resolves.toBe(false);
  });
});

describe('the language at start', () => {
  it('uses the saved language', async () => {
    mockStore.set(LANGUAGE_KEY, 'ar');

    await expect(applySavedLanguage(i18n)).resolves.toBe('ar');
    expect(i18n.language).toBe('ar');
    expect(i18n.t('buttons.back')).toBe(ar.buttons.back);
  });

  it('keeps the phone language when nothing is saved', async () => {
    await expect(applySavedLanguage(i18n)).resolves.toBe('fr');
    expect(i18n.language).toBe('fr');
  });

  it('keeps the phone language when the saved value is corrupt, and does not throw', async () => {
    mockStore.set(LANGUAGE_KEY, 'klingon');

    await expect(applySavedLanguage(i18n)).resolves.toBe('fr');
    expect(i18n.t('buttons.back')).toBe(fr.buttons.back);
  });

  it('keeps the phone language when the storage fails', async () => {
    storage.getItem.mockRejectedValueOnce(new Error('disk'));

    await expect(applySavedLanguage(i18n)).resolves.toBe('fr');
  });
});

describe('the picker (setLanguage)', () => {
  it('changes the texts at once and saves the choice', async () => {
    await expect(setLanguage('en')).resolves.toBe(true);

    expect(i18n.language).toBe('en');
    expect(i18n.t('buttons.retry')).toBe(en.buttons.retry);
    expect(mockStore.get(LANGUAGE_KEY)).toBe('en');
  });

  it('changes the tab labels too', async () => {
    await setLanguage('ar');

    expect(tabsFor('CLIENT', i18n.t).map((tab) => tab.title)).toEqual(
      Object.values(ar.tabs.client),
    );
    await setLanguage('fr');
    expect(tabsFor('CLIENT', i18n.t).map((tab) => tab.title)).toEqual(
      Object.values(fr.tabs.client),
    );
  });

  it('switch to English, "restart", still English', async () => {
    await setLanguage('en');

    // A restart: a new instance in the phone language (French), then the saved choice is applied.
    const restarted = createI18n();
    expect(restarted.language).toBe('fr');
    await applySavedLanguage(restarted);

    expect(restarted.language).toBe('en');
    expect(restarted.t('buttons.back')).toBe(en.buttons.back);
  });

  it('still changes the language when the choice can not be saved', async () => {
    storage.setItem.mockRejectedValueOnce(new Error('disk full'));

    await expect(setLanguage('ar')).resolves.toBe(false);
    expect(i18n.language).toBe('ar');
  });

  it('ignores a language the app does not have', async () => {
    await expect(setLanguage('de' as never)).resolves.toBe(false);

    expect(i18n.language).toBe('fr');
    expect(storage.setItem).not.toHaveBeenCalled();
  });
});

describe('the names in the picker', () => {
  it('are written in their own language', () => {
    expect(LANGUAGE_NAMES).toEqual({ fr: 'Français', ar: 'العربية', en: 'English' });
  });

  it('the picker texts exist in the three dictionaries', () => {
    expect([fr.language.title, en.language.title, ar.language.title]).toEqual([
      'Langue',
      'Language',
      'اللغة',
    ]);
    expect(ar.language.selected).toMatch(/[؀-ۿ]/);
  });
});
