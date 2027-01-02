import { createInstance } from 'i18next';

import { tabsFor } from '@/components/navigation/tabs';
import { createI18n, detectLanguage, pickLanguage } from '@/i18n';
import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

// The saved language lives in AsyncStorage, which has no native module in jest: an empty store.
jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: { getItem: jest.fn(async () => null), setItem: jest.fn(async () => undefined) },
}));

const mockGetLocales = jest.fn();
jest.mock('expo-localization', () => ({ getLocales: () => mockGetLocales() }));

const phone = (languageCode: string | null) => mockGetLocales.mockReturnValue([{ languageCode }]);

beforeEach(() => {
  mockGetLocales.mockReset();
  phone('fr');
});

// "tabs.client.home" for every text of a dictionary.
function keysOf(value: unknown, prefix = ''): string[] {
  if (typeof value !== 'object' || value === null) return [prefix];
  return Object.entries(value).flatMap(([key, child]) =>
    keysOf(child, prefix === '' ? key : `${prefix}.${key}`),
  );
}

function textOf(dictionary: unknown, key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>((node, part) => (node as Record<string, unknown>)[part], dictionary);
}

// "minChars_few" and "minChars_one" are forms of the same text: "minChars" ("count" picks the form).
const PLURAL_FORM = /_(zero|one|two|few|many|other)$/;
const baseKey = (key: string) => key.replace(PLURAL_FORM, '');
const baseKeysOf = (dictionary: unknown) => [...new Set(keysOf(dictionary).map(baseKey))].sort();

// Texts that are the same in every language (an example e-mail, a phone number): no Arabic letters.
const SAME_IN_EVERY_LANGUAGE = ['auth.emailPlaceholder', 'auth.phonePlaceholder'];

const ARABIC_FORMS = ['zero', 'one', 'two', 'few', 'many', 'other'];

describe('the dictionaries', () => {
  it('have exactly the same keys in French, Arabic and English', () => {
    const french = baseKeysOf(fr);

    expect(french.length).toBeGreaterThan(0);
    expect(baseKeysOf(ar)).toEqual(french);
    expect(baseKeysOf(en)).toEqual(french);
  });

  it('have no empty text', () => {
    for (const dictionary of [fr, ar, en]) {
      for (const key of keysOf(dictionary)) {
        const text = textOf(dictionary, key);
        expect(typeof text).toBe('string');
        expect((text as string).trim()).not.toBe('');
      }
    }
  });

  it('are real Arabic in ar.json (Arabic letters, no French or English left over)', () => {
    for (const key of keysOf(ar)) {
      if (SAME_IN_EVERY_LANGUAGE.includes(key)) continue;
      expect(textOf(ar, key)).toMatch(/[؀-ۿ]/);
      // A {{placeholder}} is a Latin word in every language.
      expect((textOf(ar, key) as string).replace(/{{\w+}}/g, '')).not.toMatch(/[A-Za-z]/);
    }
  });

  it('use the same {{placeholders}} in the three languages for the same key', () => {
    const placeholders = (dictionary: unknown, key: string) =>
      ((textOf(dictionary, key) as string).match(/{{\w+}}/g) ?? []).sort();

    for (const key of keysOf(fr)) {
      // A plural form of Arabic may drop the number ("حرف واحد"): only forms that exist everywhere.
      const arabicKey = keysOf(ar).includes(key) ? key : undefined;
      expect(placeholders(en, key)).toEqual(placeholders(fr, key));
      if (arabicKey && !PLURAL_FORM.test(key)) {
        expect(placeholders(ar, key)).toEqual(placeholders(fr, key));
      }
    }
  });

  it('have a plural "other" form for every counted text, and the six forms in Arabic', () => {
    const counted = baseKeysOf(fr).filter((key) =>
      keysOf(fr).some((full) => full !== key && baseKey(full) === key && PLURAL_FORM.test(full)),
    );

    expect(counted).toEqual([
      'admin.overview.chart.bookings',
      'admin.providers.services',
      'admin.stats.days',
      'auth.errors.maxBytes',
      'auth.errors.maxChars',
      'auth.errors.minChars',
      'provider.agenda.bookingCount',
      'reports.resolution.goal',
      'reports.validation.descriptionTooLong',
      'reports.validation.descriptionTooShort',
      'time.hoursAgo',
      'time.minutesAgo',
    ]);
    for (const key of counted) {
      expect(keysOf(fr)).toContain(`${key}_other`);
      expect(keysOf(en)).toContain(`${key}_other`);
      for (const form of ARABIC_FORMS) expect(keysOf(ar)).toContain(`${key}_${form}`);
    }
  });
});

describe('the tab labels come from the dictionary', () => {
  it('French: the titles of every role are the texts of fr.json', () => {
    const i18n = createI18n();
    const t = i18n.getFixedT('fr');

    expect(tabsFor('CLIENT', t).map((tab) => tab.title)).toEqual(Object.values(fr.tabs.client));
    expect(tabsFor('PROVIDER', t).map((tab) => tab.title)).toEqual(Object.values(fr.tabs.provider));
    expect(tabsFor('ADMIN', t).map((tab) => tab.title)).toEqual(Object.values(fr.tabs.admin));
  });

  it('English and Arabic: the same tabs, with the text of their dictionary', () => {
    const i18n = createI18n();

    expect(tabsFor('CLIENT', i18n.getFixedT('en')).map((tab) => tab.title)).toEqual(
      Object.values(en.tabs.client),
    );
    expect(tabsFor('CLIENT', i18n.getFixedT('ar')).map((tab) => tab.title)).toEqual(
      Object.values(ar.tabs.client),
    );
  });

  it('the screens (name) and icons do not change with the language', () => {
    const i18n = createI18n();
    const names = (language: string) =>
      tabsFor('PROVIDER', i18n.getFixedT(language)).map((tab) => `${tab.name}:${tab.icon}`);

    expect(names('en')).toEqual(names('fr'));
    expect(names('ar')).toEqual(names('fr'));
    expect(names('fr')).toEqual([
      'requests:inbox',
      'agenda:calendar',
      'services:tool',
      'account:user',
    ]);
  });
});

describe('fallback to French', () => {
  async function instanceWithout(key: string) {
    const arabic = JSON.parse(JSON.stringify(ar));
    const [group, name] = key.split('.');
    delete arabic[group][name];
    const instance = createInstance();
    await instance.init({
      resources: { fr: { translation: fr }, ar: { translation: arabic }, en: { translation: en } },
      lng: 'ar',
      fallbackLng: 'fr',
      initAsync: false,
    });
    return instance;
  }

  it('shows the French text when a key is missing in the current language', async () => {
    const instance = await instanceWithout('buttons.retry');

    expect(instance.t('buttons.retry')).toBe(fr.buttons.retry);
    expect(instance.t('buttons.back')).toBe(ar.buttons.back);
  });

  it('does not throw for a key that exists nowhere: it shows the key', () => {
    const i18n = createI18n();

    expect(() => i18n.t('does.not.exist')).not.toThrow();
    expect(i18n.t('does.not.exist')).toBe('does.not.exist');
  });

  it('uses French for a language the app does not have', () => {
    phone('de');
    const i18n = createI18n();

    expect(i18n.language).toBe('fr');
    expect(i18n.t('buttons.retry')).toBe(fr.buttons.retry);
  });
});

describe('the language comes from expo-localization', () => {
  it('uses the first preferred language of the phone', () => {
    for (const [code, text] of [
      ['fr', fr.buttons.back],
      ['en', en.buttons.back],
      ['ar', ar.buttons.back],
    ] as const) {
      phone(code);
      const i18n = createI18n();

      expect(i18n.language).toBe(code);
      expect(i18n.t('buttons.back')).toBe(text);
    }
  });

  it('reads the language code only, so "ar-TN" and "en_US" work', () => {
    expect(pickLanguage('ar-TN')).toBe('ar');
    expect(pickLanguage('en_US')).toBe('en');
    expect(pickLanguage('FR')).toBe('fr');
  });

  it('is French when the phone says nothing or expo-localization fails', () => {
    phone(null);
    expect(detectLanguage()).toBe('fr');

    mockGetLocales.mockReturnValue([]);
    expect(detectLanguage()).toBe('fr');

    mockGetLocales.mockImplementation(() => {
      throw new Error('no native module');
    });
    expect(detectLanguage()).toBe('fr');
  });
});
