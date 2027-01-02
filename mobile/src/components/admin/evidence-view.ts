import type { AppLocale } from '@/lib/locale';
import { dateTimeText, type PersonHistory, type Side } from '@/lib/evidence';

import type { EvidenceTexts } from './evidence-strings';

// How each value of the evidence is written: a missing value is "Non disponible", never a guess or a 0.

export function orNotAvailable(value: string | null, texts: EvidenceTexts): string {
  return value ?? texts.notAvailable;
}

export function dateOrNotAvailable(iso: string | null, texts: EvidenceTexts): string {
  return dateTimeText(iso) ?? texts.notAvailable;
}

export function countOrNotAvailable(value: number | null, texts: EvidenceTexts): string {
  return value === null ? texts.notAvailable : String(value);
}

// A value of a label table ("ACCEPTED" -> "Acceptée"); an unknown code is shown as it is.
export function labelOf(table: Record<string, string>, code: string): string {
  return table[code] ?? code;
}

export function sideLabel(side: Side | null, texts: EvidenceTexts): string {
  return side === null ? texts.sides.unknown : texts.sides[side];
}

// A field of a pull request that is not merged (estimate, final price, photos): shown only once the
// server sends it, and never read here (its shape is not in the contract yet).
export function pendingField(value: unknown, texts: EvidenceTexts): string {
  return value === null || value === undefined ? texts.notAvailable : texts.recorded;
}

// "2 au total, 1 ces 3 derniers mois, 0 pour absence", or "Non disponible" when a number is missing.
export function warningsLine(person: PersonHistory, texts: EvidenceTexts): string {
  const { total, inLast3Months, noShow } = person.warnings;
  if (total === null || inLast3Months === null || noShow === null) return texts.notAvailable;
  return texts.history.warningsLine
    .replace('{total}', String(total))
    .replace('{recent}', String(inLast3Months))
    .replace('{noShow}', String(noShow));
}

// "4,5 sur 5 (8 avis)" for a provider; a client has no rating: "Non disponible".
export function ratingLine(person: PersonHistory, locale: AppLocale, texts: EvidenceTexts): string {
  if (person.rating === null) return texts.notAvailable;
  const average = person.rating.average.toFixed(1);
  return texts.history.ratingValue
    .replace('{average}', locale === 'fr' ? average.replace('.', ',') : average)
    .replace('{n}', String(person.rating.count));
}

// The message of a failed load, from the code of the API.
export function loadError(code: string, texts: EvidenceTexts): string {
  if (code === 'NOT_FOUND') return texts.notFound;
  if (code === 'FORBIDDEN') return texts.forbidden;
  return texts.error;
}
