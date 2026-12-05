import { HOME_LOCALE, homeStrings } from './strings';

// "Bonsoir" from 18:00 until 04:59, "Bonjour" the rest of the day.
export function greetingFor(hour: number): string {
  const evening = hour >= 18 || hour < 5;
  return evening ? homeStrings.greetingEvening : homeStrings.greetingMorning;
}

// A number the way the locale writes it: 1240 -> "1 240", 4.8 -> "4,8" (fr-FR).
export function formatCount(value: number, decimals: number, locale: string = HOME_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}
