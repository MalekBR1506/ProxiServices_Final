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
  };
}

export function evidencePath(bookingId: string): string {
  return `/api/admin/bookings/${encodeURIComponent(bookingId)}/evidence`;
}

// "05/01/2027 10:00", in Tunis, with Latin digits in every language; null for a missing or wrong date.
export function dateTimeText(iso: string | null): string | null {
  if (iso === null || Number.isNaN(new Date(iso).getTime())) return null;
  const [year, month, day] = tunisDate(new Date(iso)).split('-');
  return `${day}/${month}/${year} ${hourText(iso)}`;
}
