// Language of the app: French, Arabic or English, taken from the phone. French is the default (and
// the reference language). There is no language picker and no i18n library yet (mobile/src/i18n/ is
// planned): until then, screens keep their texts per language in a strings file and use this.

export type AppLocale = 'fr' | 'ar' | 'en';

// 'ar-TN' -> 'ar', 'en-US' -> 'en', 'fr-FR' and anything else -> 'fr'.
export function pickLocale(tag: string | null | undefined): AppLocale {
  const language = (tag ?? '').toLowerCase().split(/[-_]/)[0];
  if (language === 'ar' || language === 'en') return language;
  return 'fr';
}

export function getAppLocale(): AppLocale {
  try {
    return pickLocale(Intl.DateTimeFormat().resolvedOptions().locale);
  } catch {
    return 'fr';
  }
}
