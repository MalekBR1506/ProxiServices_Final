import { hourText } from '@/lib/agenda';
import { tunisDate } from '@/lib/schedule';

// The evidence of a booking for the admin (task R33): what GET /api/admin/bookings/{id}/evidence
// answers (docs/api-contract.md, "Booking evidence"), read without trusting it. The panel only shows
// it: nothing here changes the booking. A value the server does not have yet (`estimate`,
// `finalPrice`, `enRouteAt`, `arrivedAt`, `photos`: pull requests not merged) is null, and the panel
// writes "Non disponible" for it, never a guess.

export type Side = 'CLIENT' | 'PROVIDER';

export type TimelineStep = { status: string; at: string | null; by: Side | null };

export type EvidenceMessage = {
  id: string;
  sender: Side | null;
  text: string;
  createdAt: string | null;
  readAt: string | null;
};

export type EvidenceReport = {
  id: string;
  reason: string;
  status: string;
  filedBy: Side | null;
  createdAt: string | null;
};

export type WarningSummary = {
  total: number | null;
  inLast3Months: number | null;
  noShow: number | null;
  latest: { id: string; reason: string; severity: string; createdAt: string | null }[];
};

export type PersonHistory = {
  userId: string | null;
  name: string | null;
  reportsAgainst: number | null;
  cancelledBookings: number | null;
  completedBookings: number | null;
  warnings: WarningSummary;
  rating: { average: number; count: number } | null;
};

export type ResponseStatus = 'ANSWERED' | 'WAITING' | 'NO_ANSWER';
export type Outcome = 'NO_ACTION' | 'WARNING' | 'CREDIT' | 'SUSPENSION';

// The case file of the report the screen was opened for (`case` of the route, #155): the person it is
// about, their version (text and photos) with its 48-hour deadline, and the decision once it is made.
export type ReportCase = {
  reportId: string;
  respondent: { userId: string | null; side: Side | null };
  responseDeadline: string | null;
  response: { text: string; photos: string[]; createdAt: string | null } | null;
  // null when the server sends a value this app does not know: shown "Non disponible".
  responseStatus: ResponseStatus | null;
  decision: { outcome: Outcome | null; reason: string | null; at: string | null } | null;
};

export type Evidence = {
  booking: {
    id: string;
    status: string | null;
    scheduledAt: string | null;
    address: string | null;
    description: string | null;
    createdAt: string | null;
    serviceTitle: string | null;
  };
  client: { userId: string | null; name: string | null };
  provider: { userId: string | null; name: string | null };
  timeline: TimelineStep[];
  messages: EvidenceMessage[];
  messagesTruncated: boolean;
  reports: EvidenceReport[];
  // Fields of pull requests that are not merged yet: null until they are.
  estimate: unknown;
  finalPrice: unknown;
  enRouteAt: string | null;
  arrivedAt: string | null;
  photos: unknown;
  history: { client: PersonHistory; provider: PersonHistory };
  case: ReportCase | null;
};

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const text = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;
const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
const side = (value: unknown): Side | null =>
  value === 'CLIENT' || value === 'PROVIDER' ? value : null;
const list = (value: unknown): Json[] => (Array.isArray(value) ? value.filter(isObject) : []);
const RESPONSE_STATUSES: readonly ResponseStatus[] = ['ANSWERED', 'WAITING', 'NO_ANSWER'];
export const OUTCOMES: readonly Outcome[] = ['NO_ACTION', 'WARNING', 'CREDIT', 'SUSPENSION'];
const responseStatus = (value: unknown): ResponseStatus | null =>
  RESPONSE_STATUSES.find((status) => status === value) ?? null;
const outcome = (value: unknown): Outcome | null => OUTCOMES.find((item) => item === value) ?? null;

function readCase(value: unknown): ReportCase | null {
  if (!isObject(value)) return null;
  const reportId = text(value.reportId);
  if (reportId === null) return null;
  const respondent = isObject(value.respondent) ? value.respondent : {};
  const response = isObject(value.response) ? value.response : null;
  const decision = isObject(value.decision) ? value.decision : null;
  return {
    reportId,
    respondent: { userId: text(respondent.userId), side: side(respondent.side) },
    responseDeadline: text(value.responseDeadline),
    response:
      response === null
        ? null
        : {
            text: typeof response.text === 'string' ? response.text : '',
            photos: Array.isArray(response.photos)
              ? response.photos.filter((photo): photo is string => text(photo) !== null)
              : [],
            createdAt: text(response.createdAt),
          },
    responseStatus: responseStatus(value.responseStatus),
    decision:
      decision === null
        ? null
        : {
            outcome: outcome(decision.outcome),
            reason: text(decision.reason),
            at: text(decision.at),
          },
  };
}

function readHistory(value: unknown): PersonHistory {
  const person = isObject(value) ? value : {};
  const warnings = isObject(person.warnings) ? person.warnings : {};
  const rating = isObject(person.rating) ? person.rating : null;
  return {
    userId: text(person.userId),
    name: text(person.name),
    reportsAgainst: count(person.reportsAgainst),
    cancelledBookings: count(person.cancelledBookings),
    completedBookings: count(person.completedBookings),
    warnings: {
      total: count(warnings.total),
      inLast3Months: count(warnings.inLast3Months),
      noShow: count(warnings.noShow),
      latest: list(warnings.latest).flatMap((warning) => {
        const id = text(warning.id);
        return id === null
          ? []
          : [
              {
                id,
                reason: text(warning.reason) ?? 'OTHER',
                severity: text(warning.severity) ?? 'NORMAL',
                createdAt: text(warning.createdAt),
              },
            ];
      }),
    },
    rating:
      rating && count(rating.average) !== null && count(rating.count) !== null
        ? { average: rating.average as number, count: rating.count as number }
        : null,
  };
}

// The answer of the route, or null when it is not an evidence at all (the screen shows an error).
// Inside it, a missing or wrong value becomes null (shown "Non disponible") or an empty list.
export function readEvidence(body: unknown): Evidence | null {
  if (!isObject(body) || !isObject(body.evidence)) return null;
  const evidence = body.evidence;
  const booking = isObject(evidence.booking) ? evidence.booking : null;
  const id = booking ? text(booking.id) : null;
  if (booking === null || id === null) return null;
  const service = isObject(booking.service) ? booking.service : {};
  const client = isObject(evidence.client) ? evidence.client : {};
  const provider = isObject(evidence.provider) ? evidence.provider : {};
  const history = isObject(evidence.history) ? evidence.history : {};

  return {
    booking: {
      id,
      status: text(booking.status),
      scheduledAt: text(booking.scheduledAt),
      address: text(booking.address),
      description: text(booking.description),
      createdAt: text(booking.createdAt),
      serviceTitle: text(service.title),
    },
    client: { userId: text(client.userId), name: text(client.name) },
    provider: { userId: text(provider.userId), name: text(provider.name) },
    timeline: list(evidence.timeline).flatMap((step) => {
      const status = text(step.status);
      return status === null ? [] : [{ status, at: text(step.at), by: side(step.by) }];
    }),
    messages: list(evidence.messages).flatMap((message) => {
      const messageId = text(message.id);
      return messageId === null
        ? []
        : [
            {
              id: messageId,
              sender: side(message.sender),
              text: typeof message.text === 'string' ? message.text : '',
              createdAt: text(message.createdAt),
              readAt: text(message.readAt),
            },
          ];
    }),
    messagesTruncated: evidence.messagesTruncated === true,
    reports: list(evidence.reports).flatMap((report) => {
      const reportId = text(report.id);
      return reportId === null
        ? []
        : [
            {
              id: reportId,
              reason: text(report.reason) ?? 'OTHER',
              status: text(report.status) ?? 'OPEN',
              filedBy: side(report.filedBy),
              createdAt: text(report.createdAt),
            },
          ];
    }),
    estimate: evidence.estimate ?? null,
    finalPrice: evidence.finalPrice ?? null,
    enRouteAt: text(evidence.enRouteAt),
    arrivedAt: text(evidence.arrivedAt),
    photos: evidence.photos ?? null,
    history: { client: readHistory(history.client), provider: readHistory(history.provider) },
    case: readCase(evidence.case),
  };
}

// The case file of one report: the route needs the report (400 without it, 404 when it is not a report
// of this booking), and writes each opening in the admin log.
export function evidencePath(bookingId: string, reportId: string): string {
  return `/api/admin/bookings/${encodeURIComponent(bookingId)}/evidence?reportId=${encodeURIComponent(reportId)}`;
}

// The report id of the link, or null when it is missing or blank (the screen then shows an error and
// calls nothing).
export function reportIdParam(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

// A photo of the version, as a link the phone may open: only https. A path of the server
// ("/uploads/porte.jpg") is joined to the API address first, so it opens only when the API is https.
// Anything else (http, javascript:, a broken link) gives null: the photo is listed but not opened.
export function safePhotoUrl(photo: string, apiUrl: string | null): string | null {
  let url: URL;
  try {
    url = photo.startsWith('/') && apiUrl ? new URL(photo, apiUrl) : new URL(photo);
  } catch {
    return null;
  }
  return url.protocol === 'https:' ? url.toString() : null;
}

// "05/01/2027 10:00", in Tunis, with Latin digits in every language; null for a missing or wrong date.
export function dateTimeText(iso: string | null): string | null {
  if (iso === null || Number.isNaN(new Date(iso).getTime())) return null;
  const [year, month, day] = tunisDate(new Date(iso)).split('-');
  return `${day}/${month}/${year} ${hourText(iso)}`;
}

// ---------- The decision (step 2) ----------

// The user id of one side of the booking.
export function userIdOf(evidence: Evidence, who: Side): string | null {
  return who === 'CLIENT' ? evidence.client.userId : evidence.provider.userId;
}

// Only a warning and a suspension fall on one person: the admin chooses who (by default the person the
// report is about; a false report can be turned against its author).
export function needsPerson(value: Outcome): boolean {
  return value === 'WARNING' || value === 'SUSPENSION';
}

export const DECISION_REASON_MIN = 5;
export const DECISION_REASON_MAX = 500;

export function decisionPath(reportId: string): string {
  return `/api/admin/reports/${encodeURIComponent(reportId)}/decision`;
}

// The body of POST /api/admin/reports/{id}/decision (docs/api-contract.md, "Report decision"). The
// server closes the report, gives the warning, writes the log and tells both people, in one call.
export function decisionBody(value: Outcome, reason: string, userId: string | null) {
  return {
    outcome: value,
    reason: reason.trim().slice(0, DECISION_REASON_MAX),
    ...(needsPerson(value) && userId !== null ? { userId } : {}),
  };
}

export function reasonIsLongEnough(reason: string): boolean {
  return reason.trim().length >= DECISION_REASON_MIN;
}

export function canDecide(
  draft: { outcome: Outcome | null; reason: string; userId: string | null },
  busy: boolean,
): boolean {
  if (busy || draft.outcome === null || !reasonIsLongEnough(draft.reason)) return false;
  return !needsPerson(draft.outcome) || draft.userId !== null;
}

// The effects of a warning as the server answers them (suspension, ranking penalty...), or null.
export type WarningEffects = {
  warningsInLast3Months: number | null;
  suspendedUntil: string | null;
  suspendedIndefinitely: boolean;
  rankingPenaltyUntil: string | null;
  confirmEachBooking: boolean;
};

export function readEffects(body: unknown): WarningEffects | null {
  if (!isObject(body) || !isObject(body.effects)) return null;
  const effects = body.effects;
  return {
    warningsInLast3Months: count(effects.warningsInLast3Months),
    suspendedUntil: text(effects.suspendedUntil),
    suspendedIndefinitely: effects.suspendedIndefinitely === true,
    rankingPenaltyUntil: text(effects.rankingPenaltyUntil),
    confirmEachBooking: effects.confirmEachBooking === true,
  };
}
