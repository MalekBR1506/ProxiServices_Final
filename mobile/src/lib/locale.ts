// Language of the app: French, Arabic or English, taken from the phone. French is the default (and
// the reference language). There is no language picker and no i18n library yet (mobile/src/i18n/ is
// planned): until then, screens keep their texts per language in a strings file and use this.

import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useSyncExternalStore } from 'react';
import { I18nManager, NativeModules, Platform } from 'react-native';

export type AppLocale = 'fr' | 'ar' | 'en';

// 'ar-TN' -> 'ar', 'en-US' -> 'en', 'fr-FR' and anything else -> 'fr'.
export function pickLocale(tag: string | null | undefined): AppLocale {
  const language = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  if (language === 'ar' || language === 'en') return language;
  return 'fr';
}

// Dev only: EXPO_PUBLIC_DEV_LOCALE ("ar", "en" or "fr") forces the language, because Expo Go on iOS
// has no per-app language. Ignored when __DEV__ is false, so a release build always follows the phone.
export function getDevLocaleOverride(): AppLocale | null {
  if (!__DEV__) return null;
  const value = (process.env.EXPO_PUBLIC_DEV_LOCALE ?? '').trim().toLowerCase();
  return value === 'ar' || value === 'en' || value === 'fr' ? value : null;
}

function firstText(value: unknown): string | null {
  if (typeof value === 'string' && value !== '') return value;
  if (Array.isArray(value) && typeof value[0] === 'string' && value[0] !== '') return value[0];
  return null;
}

// The language tag of the phone, read from its native settings. In Expo Go and Hermes, `Intl` can
// answer "en-US" on a French phone, so the native settings come first:
//  - iOS: the first of AppleLanguages (the preferred language, "fr-FR"), else AppleLocale ("fr_FR").
//  - Android: I18nManager.localeIdentifier ("fr_FR").
// Returns null when the phone does not tell.
export function readNativeLocaleTag(): string | null {
  try {
    if (Platform.OS === 'ios') {
      const settings: unknown = NativeModules.SettingsManager?.settings;
      if (typeof settings !== 'object' || settings === null) return null;
      const values = settings as { AppleLanguages?: unknown; AppleLocale?: unknown };
      return firstText(values.AppleLanguages) ?? firstText(values.AppleLocale);
    }
    if (Platform.OS === 'android') {
      return firstText(NativeModules.I18nManager?.localeIdentifier);
    }
  } catch {
    // Fall through to null: the caller falls back to Intl.
  }
  return null;
}

function getPhoneLocale(): AppLocale {
  const native = readNativeLocaleTag();
  if (native !== null) return pickLocale(native);
  try {
    return pickLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return 'fr';
  }
}

// The bridge with the language picker (src/i18n): once the i18n module is loaded it registers where the
// language chosen in the picker is read, and calls languageChanged() when it changes. Until then (and
// in tests that do not load i18n) the language is the one of the phone.
let chosenLanguage: (() => string | null) | null = null;
const languageListeners = new Set<() => void>();

export function setLanguageSource(source: (() => string | null) | null): void {
  chosenLanguage = source;
}

export function languageChanged(): void {
  for (const listener of languageListeners) listener();
}

function subscribeToLanguage(listener: () => void): () => void {
  languageListeners.add(listener);
  return () => {
    languageListeners.delete(listener);
  };
}

// The language of the app: the one chosen in the picker (saved on the phone), else the dev override,
// else the language of the phone. Screens that keep their texts per language read it here.
export function getAppLocale(): AppLocale {
  const chosen = chosenLanguage?.();
  if (chosen) return pickLocale(chosen);
  return getDevLocaleOverride() ?? getPhoneLocale();
}

// Same as getAppLocale(), and the component renders again when the language changes in the picker.
export function useAppLocale(): AppLocale {
  return useSyncExternalStore(subscribeToLanguage, getAppLocale, getAppLocale);
}

// True inside Expo Go (the store client), false in a development or a real build.
export function isExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

// Call once at app start, before the first render. Dev only: with an override, RTL is on for "ar" and
// off otherwise; without one it follows the phone language, so an Arabic phone stays RTL and a forced
// RTL left over from an earlier override is cleared. The layout direction is applied after a reload.
//
// Expo Go limit: it resets the RTL flag whenever a project opens, so with the override on "ar" the
// text is Arabic but the layout stays left-to-right there (Expo docs, "Localization", RTL). A reload
// does not help (it would loop). The mirrored layout needs a development build, or a real build on a
// phone set to Arabic.
export function applyDevRtl(): void {
  if (!__DEV__) return;
  // Without an override the direction is the one the language picker set (or the phone): leave it.
  if (getDevLocaleOverride() === null) return;
  const rtl = getAppLocale() === 'ar';
  if (rtl) I18nManager.allowRTL(true);
  I18nManager.forceRTL(rtl);
  if (rtl && isExpoGo()) {
    console.warn(
      '[locale] Expo Go does not mirror the layout (it resets RTL): the text is Arabic but the layout stays left-to-right. Use a development build to check RTL.',
    );
  }
}

// The plural forms of the texts of the app. French and English only tell 0, 1 and the rest; Arabic
// also has 2 and 3 to 10.
export type PluralForm = 'zero' | 'one' | 'two' | 'few' | 'other';

export function pluralForm(count: number, locale: AppLocale): PluralForm {
  if (count === 0) return 'zero';
  if (count === 1) return 'one';
  if (locale === 'ar') {
    if (count === 2) return 'two';
    const lastTwo = count % 100;
    if (lastTwo >= 3 && lastTwo <= 10) return 'few';
  }
  return 'other';
}
