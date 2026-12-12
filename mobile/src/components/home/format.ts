import type { AppLocale } from '@/lib/locale';

import { HOME_LOCALE, homeStringsByLocale } from './strings';

// The evening greeting from 18:00 until 04:59 ("Bonsoir"), the morning one the rest of the day
// ("Bonjour"). French by default; the screen passes the language of the phone.
export function greetingFor(hour: number, locale: AppLocale = 'fr'): string {
  const evening = hour >= 18 || hour < 5;
  const strings = homeStringsByLocale[locale];
  return evening ? strings.greetingEvening : strings.greetingMorning;
}

// A number the way the locale writes it: 1240 -> "1 240", 4.8 -> "4,8" (fr-FR).
export function formatCount(value: number, decimals: number, locale: string = HOME_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
