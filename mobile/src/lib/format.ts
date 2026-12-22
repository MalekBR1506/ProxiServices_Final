import i18n, { pickLanguage, type AppLanguage } from '@/i18n';

// Dates and prices written the way each language writes them. Small helpers with no React: the
// language is a parameter (default: the current one), so they are easy to test.
//
// Hermes (React Native 0.88) has Intl.NumberFormat and Intl.DateTimeFormat on iOS and Android, built
// on the phone's own locale data. It has NO Intl.RelativeTimeFormat, Intl.PluralRules or formatRange,
// so "il y a 5 min" and the price range are built here from the dictionaries, not from Intl.
// If a locale (fr-TN, ar-TN) is missing on a phone, Intl falls back to the nearest one (fr, ar).
//
// Nothing here throws: an invalid date or number gives an empty string.

// Tunisia for French and Arabic (Tunisian month names and separators), plain English for English.
export const LOCALES: Record<AppLanguage, string> = {
  fr: 'fr-TN',
  ar: 'ar-TN',
  en: 'en',
};

// A no-break space: a price never wraps between the number and "DT".
const NBSP = ' ';
const RANGE_DASH = `${NBSP}–${NBSP}`;
const MAX_DECIMALS = 2;

export function currentLanguage(): AppLanguage {
  return pickLanguage(i18n.language);
}

const cache = new Map<string, Intl.NumberFormat | Intl.DateTimeFormat>();

// One formatter per locale and options (building one is slow). Undefined when Intl fails.
function formatter<T extends Intl.NumberFormat | Intl.DateTimeFormat>(
  make: () => T,
  key: string,
): T | undefined {
  const cached = cache.get(key);
  if (cached) return cached as T;
  try {
    const created = make();
    cache.set(key, created);
    return created;
  } catch {
    return undefined;
  }
}

// ---------- Numbers and prices ----------

// A number, or a numeric text ("45.50": the API sends decimals as text). Anything else is invalid.
function toNumber(value: unknown): number | undefined {
  if (typeof value === 'string' && value.trim() !== '') value = Number(value);
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

// 1234.5 -> "1 234,5" (fr), "1,234.5" (en). At most two decimals, none when the number is whole.
export function formatNumber(value: unknown, language: AppLanguage = currentLanguage()): string {
  const number = toNumber(value);
  if (number === undefined) return '';
  const locale = LOCALES[language];
  const format = formatter(
    () => new Intl.NumberFormat(locale, { maximumFractionDigits: MAX_DECIMALS }),
    `n:${locale}`,
  );
  return format ? format.format(number) : String(Math.round(number * 100) / 100);
}

// 45 -> "45 DT" (fr, en), "45 د.ت" (ar). The unit comes from the dictionary (units.currency).
// A negative amount is not a price: empty.
export function formatPrice(amount: unknown, language: AppLanguage = currentLanguage()): string {
  const number = toNumber(amount);
  if (number === undefined || number < 0) return '';
  return `${formatNumber(number, language)}${NBSP}${i18n.getFixedT(language)('units.currency')}`;
}

// 45, 80 -> "45 – 80 DT": the unit is written once. The same amounts give one price. If one end is
// invalid, the other one alone; if both are, empty. The ends are put in order.
export function formatPriceRange(
  min: unknown,
  max: unknown,
  language: AppLanguage = currentLanguage(),
): string {
  const low = toNumber(min);
  const high = toNumber(max);
  const valid = (value: number | undefined): value is number => value !== undefined && value >= 0;

  if (!valid(low)) return valid(high) ? formatPrice(high, language) : '';
  if (!valid(high) || high === low) return formatPrice(low, language);

  const [from, to] = low < high ? [low, high] : [high, low];
  const unit = i18n.getFixedT(language)('units.currency');
  return `${formatNumber(from, language)}${RANGE_DASH}${formatNumber(to, language)}${NBSP}${unit}`;
}

// ---------- Dates ----------

function toDate(value: unknown): Date | undefined {
  const date =
    value instanceof Date
      ? value
      : typeof value === 'string' || typeof value === 'number'
        ? new Date(value)
        : undefined;
  return date && !Number.isNaN(date.getTime()) ? date : undefined;
}

// "4 déc.", "4 Dec", "4 ديسمبر"; with the year when `year` is true ("4 déc. 2025").
// An ISO text, a Date or a timestamp. Days are the days of the phone's time zone.
export function formatDate(
  value: unknown,
  language: AppLanguage = currentLanguage(),
  { year = false }: Readonly<{ year?: boolean }> = {},
): string {
  const date = toDate(value);
  if (!date) return '';
  const locale = LOCALES[language];
  const options: Intl.DateTimeFormatOptions = year
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { day: 'numeric', month: 'short' };
  const format = formatter(() => new Intl.DateTimeFormat(locale, options), `d:${locale}:${year}`);
  return format ? format.format(date) : date.toDateString();
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

// "just now", "5 min ago", "3 h ago", "yesterday", then "4 Dec" (with the year when it is not this
// year). Days are calendar days of the phone: 00:10 is "yesterday" for an action at 23:50.
// Built by hand from the dictionaries ("time.*"): Hermes has no Intl.RelativeTimeFormat.
export function formatRelativeDate(
  value: unknown,
  language: AppLanguage = currentLanguage(),
  now: Date = new Date(),
): string {
  const date = toDate(value);
  if (!date) return '';
  const t = i18n.getFixedT(language);

  const elapsed = now.getTime() - date.getTime();
  if (elapsed < MINUTE) return t('time.now'); // also a date a little in the future (clock gap)
  if (elapsed < HOUR) return t('time.minutesAgo', { count: Math.floor(elapsed / MINUTE) });

  const days = Math.round((startOfDay(now) - startOfDay(date)) / (24 * HOUR));
  if (days <= 0) return t('time.hoursAgo', { count: Math.floor(elapsed / HOUR) });
  if (days === 1) return t('time.yesterday');

  return formatDate(date, language, { year: date.getFullYear() !== now.getFullYear() });
}
