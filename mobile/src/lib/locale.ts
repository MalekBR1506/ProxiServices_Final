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
