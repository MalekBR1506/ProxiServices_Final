import { getLocales } from 'expo-localization';
import { createInstance, type i18n as I18n } from 'i18next';
import { initReactI18next } from 'react-i18next';

import ar from './ar.json';
import en from './en.json';
import fr from './fr.json';
import { getDevLocaleOverride, languageChanged, setLanguageSource } from '@/lib/locale';
import { DEFAULT_LANGUAGE, LANGUAGES, pickLanguage, type AppLanguage } from './languages';
import { readSavedLanguage, saveLanguage } from './storage';

export { DEFAULT_LANGUAGE, LANGUAGE_NAMES, LANGUAGES, pickLanguage } from './languages';
export type { AppLanguage } from './languages';

// The language of the app: French, Arabic or English. The order of choice: the language the person
// chose in the picker (saved on the phone), else the language of the phone (expo-localization), else
// French.
// French is the default and the fallback: a phone in any other language gets French, and a key that is
// missing in Arabic or English shows the French text, never a crash or an empty label. A key that is
// missing everywhere shows the key itself.
//
// Import this file once, at the start of the app (app/_layout.tsx), before the first screen renders.
// The texts are in fr.json, ar.json and en.json, which must keep the same keys. Screens use
//   const { t } = useTranslation();  t('buttons.retry')

// The language of the phone, from its first preferred language. French when the phone does not say.
export function detectLanguage(): AppLanguage {
  try {
    // The dev override (EXPO_PUBLIC_DEV_LOCALE) wins in development, like for the rest of the app.
    return pickLanguage(getDevLocaleOverride() ?? getLocales()[0]?.languageCode);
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

// The instance of the app (react-i18next uses it through `initReactI18next`). It starts in the phone
// language; `applySavedLanguage` then switches to the saved choice, before the first screen shows.
const i18n = createI18n();

// The bridge: getAppLocale() (lib/locale.ts, used by the screens that keep their texts per language)
// returns the language of this instance, and the screens render again when it changes.
setLanguageSource(() => i18n.language);
i18n.on('languageChanged', languageChanged);

// Switches `instance` to the language saved by the picker, when there is a valid one. Resolves
// whatever happens (a missing, damaged or unreadable value keeps the current language).
export async function applySavedLanguage(instance: I18n = i18n): Promise<AppLanguage> {
  const saved = await readSavedLanguage();
  if (saved !== null && saved !== instance.language) await instance.changeLanguage(saved);
  return pickLanguage(instance.language);
}

// What the picker calls: the texts change at once (every screen that uses `useTranslation` renders
// again), then the choice is saved so the next start uses it. A choice that is not fr, ar or en is
// ignored. Layout direction (RTL) is not handled here.
export async function setLanguage(language: AppLanguage, instance: I18n = i18n): Promise<boolean> {
  if (!LANGUAGES.includes(language)) return false;
  await instance.changeLanguage(language);
  return saveLanguage(language);
}

export default i18n;
