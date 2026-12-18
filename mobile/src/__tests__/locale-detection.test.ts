import { NativeModules, Platform } from 'react-native';

import { getAppLocale, pickLocale, readNativeLocaleTag } from '@/lib/locale';

const modules = NativeModules as Record<string, unknown>;
const globals = globalThis as unknown as { __DEV__: boolean };
const originalDev = globals.__DEV__;
const originalEnv = process.env.EXPO_PUBLIC_DEV_LOCALE;
const originalModules = {
  SettingsManager: modules.SettingsManager,
  I18nManager: modules.I18nManager,
};

function setOs(os: 'ios' | 'android') {
  jest.replaceProperty(Platform, 'OS', os);
}

function setSettings(settings: Record<string, unknown> | undefined) {
  modules.SettingsManager = settings === undefined ? undefined : { settings };
}

function setAndroidLocale(localeIdentifier: string | undefined) {
  modules.I18nManager = localeIdentifier === undefined ? undefined : { localeIdentifier };
}

// What Intl says. In Expo Go it can say "en-US" on a French phone.
function setIntlLocale(locale: string | 'throw') {
  jest.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
    if (locale === 'throw') throw new Error('Intl is not available');
    return { resolvedOptions: () => ({ locale }) } as unknown as Intl.DateTimeFormat;
  });
}

beforeEach(() => {
  globals.__DEV__ = true;
  delete process.env.EXPO_PUBLIC_DEV_LOCALE;
  setSettings(undefined);
  setAndroidLocale(undefined);
});

afterEach(() => {
  globals.__DEV__ = originalDev;
  if (originalEnv === undefined) delete process.env.EXPO_PUBLIC_DEV_LOCALE;
  else process.env.EXPO_PUBLIC_DEV_LOCALE = originalEnv;
  modules.SettingsManager = originalModules.SettingsManager;
  modules.I18nManager = originalModules.I18nManager;
  jest.restoreAllMocks();
});

describe('pickLocale', () => {
  it('ar gives Arabic, en gives English, everything else gives French', () => {
    expect(pickLocale('ar-TN')).toBe('ar');
    expect(pickLocale('ar_TN')).toBe('ar');
    expect(pickLocale('en-US')).toBe('en');
    expect(pickLocale('en_GB')).toBe('en');
    expect(pickLocale('fr-FR')).toBe('fr');
    expect(pickLocale('de-DE')).toBe('fr');
    expect(pickLocale('')).toBe('fr');
    expect(pickLocale(null)).toBe('fr');
    expect(pickLocale(undefined)).toBe('fr');
  });
});

describe('the language of the phone on iOS', () => {
  beforeEach(() => setOs('ios'));

  it('reads the first of AppleLanguages, even when Intl says English', () => {
    setSettings({ AppleLanguages: ['fr-FR', 'en-US'], AppleLocale: 'en_US' });
    setIntlLocale('en-US');
    expect(readNativeLocaleTag()).toBe('fr-FR');
    expect(getAppLocale()).toBe('fr');
  });

  it('reads Arabic and English', () => {
    setSettings({ AppleLanguages: ['ar-TN'] });
    expect(getAppLocale()).toBe('ar');
    setSettings({ AppleLanguages: ['en-GB'] });
    expect(getAppLocale()).toBe('en');
  });

  it('uses AppleLocale when AppleLanguages is missing or empty', () => {
    setSettings({ AppleLocale: 'ar_TN' });
    expect(getAppLocale()).toBe('ar');
    setSettings({ AppleLanguages: [], AppleLocale: 'en_US' });
    expect(getAppLocale()).toBe('en');
  });

  it('gives French for any other language', () => {
    setSettings({ AppleLanguages: ['de-DE'] });
    expect(getAppLocale()).toBe('fr');
  });
});

describe('the language of the phone on Android', () => {
  beforeEach(() => setOs('android'));

  it('reads I18nManager.localeIdentifier, even when Intl says English', () => {
    setAndroidLocale('fr_FR');
    setIntlLocale('en-US');
    expect(readNativeLocaleTag()).toBe('fr_FR');
    expect(getAppLocale()).toBe('fr');
  });

  it('reads Arabic and English', () => {
    setAndroidLocale('ar_TN');
    expect(getAppLocale()).toBe('ar');
    setAndroidLocale('en_US');
    expect(getAppLocale()).toBe('en');
  });
});

describe('when the native settings say nothing', () => {
  it('falls back to Intl on iOS', () => {
    setOs('ios');
    setSettings(undefined);
    setIntlLocale('ar-TN');
    expect(readNativeLocaleTag()).toBeNull();
    expect(getAppLocale()).toBe('ar');
  });

  it('falls back to Intl on Android', () => {
    setOs('android');
    setAndroidLocale(undefined);
    setIntlLocale('en-US');
    expect(getAppLocale()).toBe('en');
  });

  it('ignores an empty or invalid native value', () => {
    setOs('ios');
    setSettings({ AppleLanguages: [''], AppleLocale: 42 });
    setIntlLocale('en-US');
    expect(readNativeLocaleTag()).toBeNull();
    expect(getAppLocale()).toBe('en');
  });

  it('gives French when Intl is not available either', () => {
    setOs('ios');
    setSettings(undefined);
    setIntlLocale('throw');
    expect(getAppLocale()).toBe('fr');
  });
});

describe('the dev override', () => {
  it('wins over the language of the phone in development', () => {
    setOs('ios');
    setSettings({ AppleLanguages: ['fr-FR'] });
    process.env.EXPO_PUBLIC_DEV_LOCALE = 'ar';
    expect(getAppLocale()).toBe('ar');
    process.env.EXPO_PUBLIC_DEV_LOCALE = 'en';
    expect(getAppLocale()).toBe('en');
  });

  it('is ignored in production: the phone decides', () => {
    setOs('android');
    setAndroidLocale('fr_FR');
    process.env.EXPO_PUBLIC_DEV_LOCALE = 'ar';
    globals.__DEV__ = false;
    expect(getAppLocale()).toBe('fr');
  });
});
