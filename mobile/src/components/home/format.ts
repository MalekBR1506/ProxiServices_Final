import { HOME_LOCALE } from './strings';

// A number the way the locale writes it: 1240 -> "1 240", 4.8 -> "4,8" (fr-FR).
export function formatCount(value: number, decimals: number, locale: string = HOME_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
