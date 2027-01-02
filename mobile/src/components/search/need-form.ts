import type { AppLocale } from '@/lib/locale';

// "Je ne trouve pas mon besoin" (task R30): when the search finds nothing, the client writes what they
// need in their own words, with an optional governorate, and the app sends it to POST /api/needs
// (docs/api-contract.md, "Save a need"). No React here, so everything is tested in
// __tests__/need-form.test.ts.

export const NEEDS_PATH = '/api/needs';
export const NEED_TEXT_MAX = 200;

// The 24 governorates. `value` is what the server accepts: the French name, exactly as in
// server/lib/unmet-needs/governorates.ts (the test checks it). The labels are what the client reads.
export const NEED_GOVERNORATES = [
  { value: 'Tunis', fr: 'Tunis', ar: 'تونس', en: 'Tunis' },
  { value: 'Ariana', fr: 'Ariana', ar: 'أريانة', en: 'Ariana' },
  { value: 'Ben Arous', fr: 'Ben Arous', ar: 'بن عروس', en: 'Ben Arous' },
  { value: 'Manouba', fr: 'Manouba', ar: 'منوبة', en: 'Manouba' },
  { value: 'Nabeul', fr: 'Nabeul', ar: 'نابل', en: 'Nabeul' },
  { value: 'Zaghouan', fr: 'Zaghouan', ar: 'زغوان', en: 'Zaghouan' },
  { value: 'Bizerte', fr: 'Bizerte', ar: 'بنزرت', en: 'Bizerte' },
  { value: 'Béja', fr: 'Béja', ar: 'باجة', en: 'Beja' },
  { value: 'Jendouba', fr: 'Jendouba', ar: 'جندوبة', en: 'Jendouba' },
  { value: 'Le Kef', fr: 'Le Kef', ar: 'الكاف', en: 'Kef' },
  { value: 'Siliana', fr: 'Siliana', ar: 'سليانة', en: 'Siliana' },
  { value: 'Sousse', fr: 'Sousse', ar: 'سوسة', en: 'Sousse' },
  { value: 'Monastir', fr: 'Monastir', ar: 'المنستير', en: 'Monastir' },
  { value: 'Mahdia', fr: 'Mahdia', ar: 'المهدية', en: 'Mahdia' },
  { value: 'Sfax', fr: 'Sfax', ar: 'صفاقس', en: 'Sfax' },
  { value: 'Kairouan', fr: 'Kairouan', ar: 'القيروان', en: 'Kairouan' },
  { value: 'Kasserine', fr: 'Kasserine', ar: 'القصرين', en: 'Kasserine' },
  { value: 'Sidi Bouzid', fr: 'Sidi Bouzid', ar: 'سيدي بوزيد', en: 'Sidi Bouzid' },
  { value: 'Gabès', fr: 'Gabès', ar: 'قابس', en: 'Gabes' },
  { value: 'Médenine', fr: 'Médenine', ar: 'مدنين', en: 'Medenine' },
  { value: 'Tataouine', fr: 'Tataouine', ar: 'تطاوين', en: 'Tataouine' },
  { value: 'Gafsa', fr: 'Gafsa', ar: 'قفصة', en: 'Gafsa' },
  { value: 'Tozeur', fr: 'Tozeur', ar: 'توزر', en: 'Tozeur' },
  { value: 'Kébili', fr: 'Kébili', ar: 'قبلي', en: 'Kebili' },
] as const;

export type NeedGovernorate = (typeof NEED_GOVERNORATES)[number]['value'];

// The options of the governorate field, in the language of the app.
export function governorateOptions(locale: AppLocale): { value: NeedGovernorate; label: string }[] {
  return NEED_GOVERNORATES.map((governorate) => ({
    value: governorate.value,
    label: governorate[locale],
  }));
}

// The same rules as the server: 1 to 200 characters once trimmed, with at least one letter or digit.
export type NeedProblem = 'empty' | 'tooLong' | 'noLetter';

// A digit, a Latin letter (accents included) or an Arabic letter: plain ranges, no Unicode property
// escapes, so every JavaScript engine of the phones reads it.
const LETTER_OR_DIGIT = /[0-9A-Za-z\u00C0-\u024F\u0600-\u06FF]/;

export function checkNeed(text: string): NeedProblem | null {
  const trimmed = text.trim();
  if (trimmed === '') return 'empty';
  if (trimmed.length > NEED_TEXT_MAX) return 'tooLong';
  if (!LETTER_OR_DIGIT.test(trimmed)) return 'noLetter';
  return null;
}

// The body of POST /api/needs. No `keyword`: the server takes the trade word of the text itself.
export function needBody(text: string, governorate: NeedGovernorate | null) {
  return { text: text.trim(), governorate };
}

// The link shows when the search answered and found nobody (not while it loads, not after an error).
export function offerNeed({
  items,
  loading,
  error,
}: Readonly<{ items: readonly unknown[] | null; loading: boolean; error: boolean }>): boolean {
  return items !== null && items.length === 0 && !loading && !error;
}

// The form opens with what the client typed in the search, so they do not write it twice.
export function needStartText(query: string): string {
  return query.trim().slice(0, NEED_TEXT_MAX);
}

export type NeedErrorKey = 'network' | 'login' | 'clientsOnly' | 'tooMany' | 'invalid' | 'other';

export function needErrorKey(code: string): NeedErrorKey {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return 'network';
    case 'UNAUTHENTICATED':
      return 'login';
    case 'FORBIDDEN':
      return 'clientsOnly';
    case 'RATE_LIMITED':
      return 'tooMany';
    case 'VALIDATION_ERROR':
      return 'invalid';
    default:
      return 'other';
  }
}
