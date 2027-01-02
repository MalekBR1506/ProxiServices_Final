import type { AppLocale } from '@/lib/locale';
import {
  dateTimeText,
  otherSide,
  type Evidence,
  type EvidenceReport,
  type PersonHistory,
  type Side,
  type WarningEffects,
} from '@/lib/evidence';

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

// ---------- The decision (step 2) ----------

// The report being decided, from the reports of the evidence; null when it is not there.
export function reportOf(evidence: Evidence, reportId: string | null): EvidenceReport | null {
  if (reportId === null) return null;
  return evidence.reports.find((report) => report.id === reportId) ?? null;
}

// What to tell the admin about the other side: who to ask for a version, and how (by hand).
export function otherSideText(
  evidence: Evidence,
  filedBy: Side | null,
  texts: EvidenceTexts,
): string {
  const side = otherSide(filedBy);
  if (side === null) return texts.decision.otherSideUnknown;
  const name = side === 'CLIENT' ? evidence.client.name : evidence.provider.name;
  return texts.decision.otherSide
    .replace('{side}', texts.sides[side])
    .replace('{name}', name ?? texts.notAvailable);
}

// The message of a failed warning or decision, from the code of the API.
export function actionError(code: string, texts: EvidenceTexts): string {
  const { errors } = texts.decision;
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return errors.network;
    case 'USER_NOT_IN_REPORT':
      return errors.notInReport;
    case 'NOT_FOUND':
      return errors.notFound;
    case 'INVALID_TRANSITION':
      return errors.transition;
    case 'VALIDATION_ERROR':
      return errors.validation;
    default:
      return errors.other;
  }
}

// The steps the server applied after a warning, one line each (none when nothing changed).
export function effectsLines(effects: WarningEffects, texts: EvidenceTexts): string[] {
  const { decision } = texts;
  const lines: string[] = [];
  if (effects.warningsInLast3Months !== null) {
    lines.push(decision.effectsRecent.replace('{n}', String(effects.warningsInLast3Months)));
  }
  if (effects.suspendedIndefinitely) lines.push(decision.effectsSuspendedForever);
  else if (effects.suspendedUntil !== null) {
    lines.push(
      decision.effectsSuspendedUntil.replace(
        '{date}',
        dateOrNotAvailable(effects.suspendedUntil, texts),
      ),
    );
  }
  if (effects.rankingPenaltyUntil !== null) {
    lines.push(
      decision.effectsPenaltyUntil.replace(
        '{date}',
        dateOrNotAvailable(effects.rankingPenaltyUntil, texts),
      ),
    );
  }
  if (effects.confirmEachBooking) lines.push(decision.effectsConfirm);
  return lines;
}
