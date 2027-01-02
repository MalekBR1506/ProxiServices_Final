import type Feather from '@expo/vector-icons/Feather';
import type { Href } from 'expo-router';

import { relativeDate } from './admin-log';
import { bookingNumberText } from './booking-number';

// The reports about bookings (docs/api-contract.md, "Reports"): types of the answers and the pure
// helpers of the admin list, the report form and the "Signaler un problème" button. No React here, so everything
// is tested in __tests__/reports.test.ts. The texts are French for now: they move to i18n when it is
// added.

export type ReportReason = 'NO_SHOW' | 'QUALITY' | 'PRICE' | 'BEHAVIOUR' | 'OTHER';
export type ReportStatus = 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';

// An item of GET /api/admin/reports.
export type AdminReport = {
  id: string;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  // What the admin wrote when handling it, and when it was closed (ISO date): null until then.
  adminNote: string | null;
  resolvedAt: string | null;
  // ISO dates.
  createdAt: string;
  updatedAt: string;
  reporter: { id: string; name: string };
  booking: {
    id: string;
    number: string;
    status: string;
    scheduledAt: string;
    client: { id: string; name: string };
    provider: { id: string; name: string };
  };
};

export type ReportCounts = Record<ReportStatus, number>;

export type AdminReportsPage = {
  items: AdminReport[];
  page: number;
  limit: number;
  total: number;
  counts: ReportCounts;
};

// ---------- Reasons ----------

export const REASONS: readonly { value: ReportReason; label: string }[] = [
  { value: 'NO_SHOW', label: 'Absence au rendez-vous' },
  { value: 'QUALITY', label: 'Travail mal fait ou non terminé' },
  { value: 'PRICE', label: 'Prix différent du devis' },
  { value: 'BEHAVIOUR', label: 'Comportement inapproprié' },
  { value: 'OTHER', label: 'Autre problème' },
];

// The same reasons, worded for who writes the report: the client speaks about the provider, and the
// provider about the client.
const WORDING: Record<'CLIENT' | 'PROVIDER', Partial<Record<ReportReason, string>>> = {
  CLIENT: { NO_SHOW: "L'artisan n'est pas venu" },
  PROVIDER: {
    NO_SHOW: "Le client n'était pas présent",
    QUALITY: 'Désaccord sur la qualité du travail',
    PRICE: 'Désaccord sur le prix',
  },
};

export function reasonsFor(role: string | undefined): { value: ReportReason; label: string }[] {
  const wording = WORDING[role === 'PROVIDER' ? 'PROVIDER' : 'CLIENT'];
  return REASONS.map(({ value, label }) => ({ value, label: wording[value] ?? label }));
}

// ---------- The button on a booking ----------

export const REPORT_LABEL = 'Signaler un problème';

export function reportAccessibilityLabel(name: string): string {
  return `${REPORT_LABEL} avec ${name}`;
}

export function reportHref(bookingId: string): Href {
  return { pathname: '/report/[bookingId]', params: { bookingId } };
}

// A booking can be reported once it was accepted: while it is accepted or in progress, after it is
// completed, or cancelled after being accepted. A pending or declined request has nothing to report.
export function canReport(booking: { status: string; acceptedAt?: string | null }): boolean {
  switch (booking.status) {
    case 'ACCEPTED':
    case 'IN_PROGRESS':
    case 'COMPLETED':
      return true;
    case 'CANCELLED':
      return Boolean(booking.acceptedAt);
    default:
      return false;
  }
}

export const OPEN_REPORT_LABEL = 'Signalement en cours';
export const MY_REPORTS_PATH = '/api/reports/mine?limit=50';

// The bookings the caller already reported and that the admins have not closed yet.
export function openReportIds(
  reports: readonly { bookingId: string; status: string }[],
): ReadonlySet<string> {
  return new Set(
    reports
      .filter((report) => report.status === 'OPEN' || report.status === 'IN_REVIEW')
      .map((report) => report.bookingId),
  );
}

// The title of a report in the admin list.
export function reasonLabel(reason: string): string {
  return REASONS.find((entry) => entry.value === reason)?.label ?? 'Problème signalé';
}

// ---------- Status → label and badge ----------

export type StatusLook = {
  label: string;
  variant: 'good' | 'warning' | 'critical' | 'neutral';
  icon: keyof typeof Feather.glyphMap;
};

// Each badge has an icon and a word, so the colour is never the only signal.
export function describeStatus(status: string): StatusLook {
  switch (status) {
    case 'OPEN':
      return { label: 'Ouvert', variant: 'critical', icon: 'alert-triangle' };
    case 'IN_REVIEW':
      return { label: 'En cours', variant: 'warning', icon: 'clock' };
    case 'RESOLVED':
      return { label: 'Résolu', variant: 'good', icon: 'check' };
    case 'REJECTED':
      return { label: 'Rejeté', variant: 'neutral', icon: 'slash' };
    default:
      // A status added by the server after this version of the app.
      return { label: 'Signalement', variant: 'neutral', icon: 'flag' };
  }
}

// A closed report can not be changed any more (the server answers 409).
export function isClosed(status: string): boolean {
  return status === 'RESOLVED' || status === 'REJECTED';
}

// ---------- What an admin can do ----------

export type RequestableStatus = 'IN_REVIEW' | 'RESOLVED' | 'REJECTED';

// The same table as the server (lib/admin/reports.ts): from which status the admin can go to each one.
const TRANSITIONS: Record<RequestableStatus, readonly ReportStatus[]> = {
  IN_REVIEW: ['OPEN'],
  RESOLVED: ['OPEN', 'IN_REVIEW'],
  REJECTED: ['OPEN', 'IN_REVIEW'],
};

export const ACTION_LABELS: Record<RequestableStatus, string> = {
  IN_REVIEW: 'Prendre en charge',
  RESOLVED: 'Marquer comme résolu',
  REJECTED: 'Rejeter le signalement',
};

// The actions offered for a report in `status`, in the order of the buttons. None for a closed report.
export function nextActions(status: string): RequestableStatus[] {
  return (Object.keys(TRANSITIONS) as RequestableStatus[]).filter((target) =>
    (TRANSITIONS[target] as readonly string[]).includes(status),
  );
}

export const NOTE_MAX = 500;

// ---------- Filters ----------

export const REPORT_FILTERS = [
  { value: 'all', label: 'Tous', status: undefined },
  { value: 'open', label: 'Ouverts', status: 'OPEN' },
  { value: 'review', label: 'En cours', status: 'IN_REVIEW' },
  { value: 'resolved', label: 'Résolus', status: 'RESOLVED' },
  { value: 'rejected', label: 'Rejetés', status: 'REJECTED' },
] as const;

export type ReportFilter = (typeof REPORT_FILTERS)[number]['value'];

export const REPORTS_PAGE_SIZE = 20;

// The path of one page of the list for a filter. `search` is a part of a booking number ("26-000123"):
// only the reports of the bookings that match are listed. Blank spaces around it are ignored.
export function reportsPath(filter: ReportFilter, page: number, search = ''): string {
  const status = REPORT_FILTERS.find((entry) => entry.value === filter)?.status;
  const query = [`page=${page}`, `limit=${REPORTS_PAGE_SIZE}`];
  if (status) query.push(`status=${status}`);
  const term = search.trim();
  if (term !== '') query.push(`q=${encodeURIComponent(term)}`);
  return `/api/admin/reports?${query.join('&')}`;
}

// The label of a chip: "Ouverts · 2". "Tous" and a count that is not known yet have no number.
export function chipLabel(filter: ReportFilter, counts: ReportCounts | null): string {
  const entry = REPORT_FILTERS.find((candidate) => candidate.value === filter);
  if (!entry) return '';
  if (!entry.status || counts === null) return entry.label;
  return `${entry.label} · ${counts[entry.status]}`;
}

// ---------- Rows ----------

// "N° DPN-26-000123": the number of the booking, the same everywhere in the app.
export function bookingRef(booking: Pick<AdminReport['booking'], 'number'>): string {
  return bookingNumberText(booking.number);
}

// "Leila contre Sami": who wrote the report, against the other person of the booking.
export function parties(report: Pick<AdminReport, 'reporter' | 'booking'>): string {
  const { reporter, booking } = report;
  const other = reporter.id === booking.client.id ? booking.provider : booking.client;
  return `${reporter.name} contre ${other.name}`;
}

// The second line of a row: the booking and who reports whom. A closed report shows what the admin
// wrote instead of the parties, when there is a note ("Réservation #0998 · remboursé 40 DT").
export function rowSubtitle(report: AdminReport): string {
  const ref = bookingRef(report.booking);
  if (isClosed(report.status) && report.adminNote) return `${ref} · ${report.adminNote}`;
  return `${ref} · ${parties(report)}`;
}

// The date of a row, relative to `now` ("il y a 2 h", "hier", "28 nov.").
export function rowDate(report: Pick<AdminReport, 'createdAt'>, now: Date = new Date()): string {
  return relativeDate(report.createdAt, now);
}

// The whole row as one sentence for a screen reader.
export function rowSpoken(report: AdminReport, now: Date = new Date()): string {
  return `${describeStatus(report.status).label}, ${reasonLabel(report.reason)}, ${rowSubtitle(report)}, ${rowDate(report, now)}`;
}

// ---------- Paging ----------

// Adds a page after the rows already shown, without a duplicate: if a report is sent while the admin
// scrolls, the next page can start with a row that was already shown.
export function appendReports(shown: readonly AdminReport[], next: readonly AdminReport[]) {
  const ids = new Set(shown.map((item) => item.id));
  return [...shown, ...next.filter((item) => !ids.has(item.id))];
}

export function hasMoreReports(shown: number, total: number): boolean {
  return shown < total;
}

// ---------- The average time to resolve ----------

// The goal of the team, written on the card of the design: "objectif : moins de 2 jours".
export const RESOLUTION_GOAL_DAYS = 2;

// "1,6 j" (French comma). "—" when no report was closed yet.
export function resolutionValue(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return '—';
  return `${String(days).replace('.', ',')} j`;
}

export const RESOLUTION_GOAL_TEXT = `objectif : moins de ${RESOLUTION_GOAL_DAYS} jours`;

// ---------- Messages ----------

// The French message of a failed load, from the code of the ApiError.
export function loadErrorMessage(code: string): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return 'Impossible de joindre le serveur. Vérifiez la connexion.';
    case 'FORBIDDEN':
      return "Vous n'avez pas accès aux signalements.";
    default:
      return "Les signalements n'ont pas pu être chargés.";
  }
}

// The French message of a failed change of status.
export function changeErrorMessage(code: string): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return 'Impossible de joindre le serveur. Vérifiez la connexion.';
    case 'INVALID_TRANSITION':
      return 'Ce signalement a déjà été traité par un autre administrateur.';
    case 'NOT_FOUND':
      return "Ce signalement n'existe plus.";
    case 'VALIDATION_ERROR':
      return 'La note est trop longue.';
    default:
      return "Le signalement n'a pas pu être modifié. Réessayez.";
  }
}

// ---------- The report form ----------

export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;

export type ReportDraft = { reason: ReportReason | null; description: string };
export type ReportDraftErrors = { reason?: string; description?: string };

// The same rules as the server (lib/validation/report.ts): a reason, and a description of 10 to 1000
// characters once trimmed. An empty object means the form can be sent.
export function validateReport(draft: ReportDraft): ReportDraftErrors {
  const errors: ReportDraftErrors = {};
  if (draft.reason === null) errors.reason = 'Choisissez un motif.';

  const length = draft.description.trim().length;
  if (length === 0) {
    errors.description = 'Décrivez le problème.';
  } else if (length < DESCRIPTION_MIN) {
    errors.description = `Écrivez au moins ${DESCRIPTION_MIN} caractères.`;
  } else if (length > DESCRIPTION_MAX) {
    errors.description = `Écrivez au plus ${DESCRIPTION_MAX} caractères.`;
  }
  return errors;
}

// The body of POST /api/reports. The caller has checked the draft first.
export function reportBody(
  bookingId: string,
  draft: { reason: ReportReason; description: string },
): { bookingId: string; reason: ReportReason; description: string } {
  return { bookingId, reason: draft.reason, description: draft.description.trim() };
}

// The French message of a failed send, from the code of the ApiError.
export function sendErrorMessage(code: string): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return 'Impossible de joindre le serveur. Vérifiez votre connexion.';
    case 'REPORT_ALREADY_EXISTS':
      return 'Vous avez déjà un signalement en cours pour cette réservation.';
    case 'BOOKING_NOT_REPORTABLE':
      return "Cette réservation ne peut pas être signalée : elle n'a pas été acceptée.";
    case 'NOT_FOUND':
      return 'Cette réservation est introuvable.';
    case 'FORBIDDEN':
      return 'Vous ne pouvez pas signaler cette réservation.';
    default:
      return "Le signalement n'a pas pu être envoyé. Réessayez.";
  }
}
