import type Feather from '@expo/vector-icons/Feather';
import type { Href } from 'expo-router';
import type { TFunction } from 'i18next';

import i18n from '@/i18n';

import { relativeDate } from './admin-log';
import { formatNumber } from './format';

// The reports about bookings (docs/api-contract.md, "Reports"): types of the answers and the pure
// helpers of the admin list, the report form and the "Signaler un problème" button. No React here, so everything
// is tested in __tests__/reports.test.ts. The texts come from the dictionaries (group "reports" of
// src/i18n/*.json). A component passes the `t` of useTranslation() as the last argument, so React
// Compiler sees the language change; without it, the text is read in the current language.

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

// A text of the dictionary, with the `t` of the component when there is one.
function text(t: TFunction | undefined, key: string, values?: Record<string, unknown>): string {
  return values === undefined ? (t ?? i18n.t)(key) : (t ?? i18n.t)(key, values);
}

// An object whose `label` is read in the current language each time (for the lists of constants).
function withLabel<T extends object>(entry: T, key: string): T & { readonly label: string } {
  return Object.defineProperty({ ...entry }, 'label', {
    enumerable: true,
    get: () => i18n.t(key),
  }) as T & { readonly label: string };
}

// ---------- Reasons ----------

const REASON_VALUES: readonly ReportReason[] = [
  'NO_SHOW',
  'QUALITY',
  'PRICE',
  'BEHAVIOUR',
  'OTHER',
];

export const REASONS: readonly { value: ReportReason; readonly label: string }[] =
  REASON_VALUES.map((value) => withLabel({ value }, `reports.reasons.${value}`));

// The same reasons, worded for who writes the report: the client speaks about the provider, and the
// provider about the client. The reasons without a wording of their own keep the common label.
const WORDING: Record<'client' | 'provider', readonly ReportReason[]> = {
  client: ['NO_SHOW'],
  provider: ['NO_SHOW', 'QUALITY', 'PRICE'],
};

export function reasonsFor(
  role: string | undefined,
  t?: TFunction,
): { value: ReportReason; label: string }[] {
  const who = role === 'PROVIDER' ? 'provider' : 'client';
  return REASON_VALUES.map((value) => ({
    value,
    label: WORDING[who].includes(value)
      ? text(t, `reports.reasonsByRole.${who}.${value}`)
      : text(t, `reports.reasons.${value}`),
  }));
}

// ---------- The button on a booking ----------

export function reportLabel(t?: TFunction): string {
  return text(t, 'reports.report');
}

// The French label, for the code that has not moved to reportLabel(t) yet.
export const REPORT_LABEL = 'Signaler un problème';

export function reportAccessibilityLabel(name: string, t?: TFunction): string {
  return text(t, 'reports.reportWith', { name });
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

export function openReportLabel(t?: TFunction): string {
  return text(t, 'reports.openReport');
}

// The French label, for the code that has not moved to openReportLabel(t) yet.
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
export function reasonLabel(reason: string, t?: TFunction): string {
  return (REASON_VALUES as readonly string[]).includes(reason)
    ? text(t, `reports.reasons.${reason}`)
    : text(t, 'reports.unknownReason');
}

// ---------- Status → label and badge ----------

export type StatusLook = {
  label: string;
  variant: 'good' | 'warning' | 'critical' | 'neutral';
  icon: keyof typeof Feather.glyphMap;
};

// Each badge has an icon and a word, so the colour is never the only signal.
export function describeStatus(status: string, t?: TFunction): StatusLook {
  switch (status) {
    case 'OPEN':
      return { label: text(t, 'reports.status.OPEN'), variant: 'critical', icon: 'alert-triangle' };
    case 'IN_REVIEW':
      return { label: text(t, 'reports.status.IN_REVIEW'), variant: 'warning', icon: 'clock' };
    case 'RESOLVED':
      return { label: text(t, 'reports.status.RESOLVED'), variant: 'good', icon: 'check' };
    case 'REJECTED':
      return { label: text(t, 'reports.status.REJECTED'), variant: 'neutral', icon: 'slash' };
    default:
      // A status added by the server after this version of the app.
      return { label: text(t, 'admin.history.targets.report'), variant: 'neutral', icon: 'flag' };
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

export function actionLabel(status: RequestableStatus, t?: TFunction): string {
  return text(t, `reports.actions.${status}`);
}

// The same labels as an object, each read in the current language.
export const ACTION_LABELS: Readonly<Record<RequestableStatus, string>> = Object.defineProperties(
  {} as Record<RequestableStatus, string>,
  Object.fromEntries(
    (['IN_REVIEW', 'RESOLVED', 'REJECTED'] as const).map((status) => [
      status,
      { enumerable: true, get: () => actionLabel(status) },
    ]),
  ),
);

// The actions offered for a report in `status`, in the order of the buttons. None for a closed report.
export function nextActions(status: string): RequestableStatus[] {
  return (Object.keys(TRANSITIONS) as RequestableStatus[]).filter((target) =>
    (TRANSITIONS[target] as readonly string[]).includes(status),
  );
}

export const NOTE_MAX = 500;

// ---------- Filters ----------

// `label` is read in the current language; filterLabel(value, t) is the same text for a component.
export const REPORT_FILTERS = [
  withLabel({ value: 'all', status: undefined } as const, 'reports.filters.all'),
  withLabel({ value: 'open', status: 'OPEN' } as const, 'reports.filters.open'),
  withLabel({ value: 'review', status: 'IN_REVIEW' } as const, 'reports.filters.review'),
  withLabel({ value: 'resolved', status: 'RESOLVED' } as const, 'reports.filters.resolved'),
  withLabel({ value: 'rejected', status: 'REJECTED' } as const, 'reports.filters.rejected'),
] as const;

export type ReportFilter = (typeof REPORT_FILTERS)[number]['value'];

export function filterLabel(filter: ReportFilter, t?: TFunction): string {
  return text(t, `reports.filters.${filter}`);
}

export const REPORTS_PAGE_SIZE = 20;

// The path of one page of the list for a filter.
export function reportsPath(filter: ReportFilter, page: number): string {
  const status = REPORT_FILTERS.find((entry) => entry.value === filter)?.status;
  const query = [`page=${page}`, `limit=${REPORTS_PAGE_SIZE}`];
  if (status) query.push(`status=${status}`);
  return `/api/admin/reports?${query.join('&')}`;
}

// The label of a chip: "Ouverts · 2". "Tous" and a count that is not known yet have no number.
export function chipLabel(
  filter: ReportFilter,
  counts: ReportCounts | null,
  t?: TFunction,
): string {
  const entry = REPORT_FILTERS.find((candidate) => candidate.value === filter);
  if (!entry) return '';
  const label = filterLabel(entry.value, t);
  if (!entry.status || counts === null) return label;
  return `${label} · ${formatNumber(counts[entry.status])}`;
}

// ---------- Rows ----------

// "Réservation #4F2A": the last four characters of the id, in capitals, so a row can be told apart.
export function bookingRef(bookingId: string, t?: TFunction): string {
  return text(t, 'reports.bookingRef', { ref: bookingId.slice(-4).toUpperCase() });
}

// "Leila contre Sami": who wrote the report, against the other person of the booking.
export function parties(report: Pick<AdminReport, 'reporter' | 'booking'>, t?: TFunction): string {
  const { reporter, booking } = report;
  const other = reporter.id === booking.client.id ? booking.provider : booking.client;
  return text(t, 'reports.parties', { reporter: reporter.name, other: other.name });
}

// The second line of a row: the booking and who reports whom. A closed report shows what the admin
// wrote instead of the parties, when there is a note ("Réservation #0998 · remboursé 40 DT").
export function rowSubtitle(report: AdminReport, t?: TFunction): string {
  const ref = bookingRef(report.booking.id, t);
  if (isClosed(report.status) && report.adminNote) return `${ref} · ${report.adminNote}`;
  return `${ref} · ${parties(report, t)}`;
}

// The date of a row, relative to `now` ("il y a 2 h", "hier", "28 nov.").
export function rowDate(report: Pick<AdminReport, 'createdAt'>, now: Date = new Date()): string {
  return relativeDate(report.createdAt, now);
}

// The whole row as one sentence for a screen reader.
export function rowSpoken(report: AdminReport, now: Date = new Date(), t?: TFunction): string {
  return [
    describeStatus(report.status, t).label,
    reasonLabel(report.reason, t),
    rowSubtitle(report, t),
    rowDate(report, now),
  ].join(', ');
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

// "1,6 j" in French, "1.6 d" in English. "—" when no report was closed yet.
export function resolutionValue(days: number | null, t?: TFunction): string {
  if (days === null || !Number.isFinite(days)) return '—';
  return text(t, 'reports.resolution.value', { value: formatNumber(days) });
}

export function resolutionGoalText(t?: TFunction): string {
  return text(t, 'reports.resolution.goal', { count: RESOLUTION_GOAL_DAYS });
}

// The French text, for the code that has not moved to resolutionGoalText(t) yet.
export const RESOLUTION_GOAL_TEXT = `objectif : moins de ${RESOLUTION_GOAL_DAYS} jours`;

// ---------- Messages ----------

// The message of a failed load, from the code of the ApiError.
export function loadErrorMessage(code: string, t?: TFunction): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return text(t, 'admin.history.loadErrors.network');
    case 'FORBIDDEN':
      return text(t, 'reports.loadErrors.forbidden');
    default:
      return text(t, 'reports.loadErrors.generic');
  }
}

// The message of a failed change of status.
export function changeErrorMessage(code: string, t?: TFunction): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return text(t, 'admin.history.loadErrors.network');
    case 'INVALID_TRANSITION':
      return text(t, 'reports.changeErrors.alreadyHandled');
    case 'NOT_FOUND':
      return text(t, 'reports.changeErrors.gone');
    case 'VALIDATION_ERROR':
      return text(t, 'reports.changeErrors.noteTooLong');
    default:
      return text(t, 'reports.changeErrors.generic');
  }
}

// ---------- The report form ----------

export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;

export type ReportDraft = { reason: ReportReason | null; description: string };
export type ReportDraftErrors = { reason?: string; description?: string };

// The same rules as the server (lib/validation/report.ts): a reason, and a description of 10 to 1000
// characters once trimmed. An empty object means the form can be sent.
export function validateReport(draft: ReportDraft, t?: TFunction): ReportDraftErrors {
  const errors: ReportDraftErrors = {};
  if (draft.reason === null) errors.reason = text(t, 'reports.validation.reasonRequired');

  const length = draft.description.trim().length;
  if (length === 0) {
    errors.description = text(t, 'reports.validation.descriptionRequired');
  } else if (length < DESCRIPTION_MIN) {
    errors.description = text(t, 'reports.validation.descriptionTooShort', {
      count: DESCRIPTION_MIN,
    });
  } else if (length > DESCRIPTION_MAX) {
    errors.description = text(t, 'reports.validation.descriptionTooLong', {
      count: DESCRIPTION_MAX,
    });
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

// The message of a failed send, from the code of the ApiError.
export function sendErrorMessage(code: string, t?: TFunction): string {
  switch (code) {
    case 'NETWORK_ERROR':
    case 'NO_API_URL':
      return text(t, 'errors.network');
    case 'REPORT_ALREADY_EXISTS':
      return text(t, 'reports.sendErrors.alreadyOpen');
    case 'BOOKING_NOT_REPORTABLE':
      return text(t, 'reports.sendErrors.notReportable');
    case 'NOT_FOUND':
      return text(t, 'reports.sendErrors.notFound');
    case 'FORBIDDEN':
      return text(t, 'reports.sendErrors.forbidden');
    default:
      return text(t, 'reports.sendErrors.generic');
  }
}
