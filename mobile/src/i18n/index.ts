import { getLocales } from 'expo-localization';
import { createInstance, type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

import ar from './ar.json';
import en from './en.json';
import fr from './fr.json';

// The language of the app: French, Arabic or English, taken from the phone (expo-localization).
// French is the default and the fallback: a phone in any other language gets French, and a key that is
// missing in Arabic or English shows the French text, never a crash or an empty label. A key that is
// missing everywhere shows the key itself.
//
// Import this file once, at the start of the app (app/_layout.tsx), before the first screen renders.
// The texts are in fr.json, ar.json and en.json, which must keep the same keys. Screens use
//   const { t } = useTranslation();  t('buttons.retry')

export const LANGUAGES = ['fr', 'ar', 'en'] as const;
export type AppLanguage = (typeof LANGUAGES)[number];
export const DEFAULT_LANGUAGE: AppLanguage = 'fr';

// 'ar' -> 'ar', 'en' -> 'en', 'fr', anything else, null or undefined -> 'fr'.
export function pickLanguage(code: string | null | undefined): AppLanguage {
  const language = (code ?? '').toLowerCase().split(/[-_]/)[0];
  return LANGUAGES.find((candidate) => candidate === language) ?? DEFAULT_LANGUAGE;
}

// The language of the phone, from its first preferred language. French when the phone does not say.
export function detectLanguage(): AppLanguage {
  try {
    return pickLanguage(getLocales()[0]?.languageCode);
  } catch {
    return DEFAULT_LANGUAGE;
  }
}

export const resources = {
  fr: { translation: fr },
  ar: { translation: ar },
  en: { translation: en },
} as const;

// A new i18next instance with the three dictionaries, set to `language` (by default the language of
// the phone). Inline resources load at once, so `t()` works as soon as it returns.
export function createI18n(language: AppLanguage = detectLanguage()): I18n {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    resources,
    lng: language,
    fallbackLng: DEFAULT_LANGUAGE,
    supportedLngs: [...LANGUAGES],
    initAsync: false,
    // The texts are shown by React Native, which does not need HTML escaping.
    interpolation: { escapeValue: false },
  });
  return instance;
}

// The instance of the app (react-i18next uses it through `initReactI18next`).
const i18n = createI18n();

export default i18n;
