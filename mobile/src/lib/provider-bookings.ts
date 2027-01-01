// What the provider requests screen needs (docs/api-contract.md, "The booking object"): the booking as a
// provider sees it, the two sections of the screen and the French texts of a card. The labels, the
// badges, the date and the price come from lib/bookings.ts (task I7).

import {
  bookingWhenText,
  cancelPath,
  priceRange,
  serviceTitle,
  STATUS_LABELS,
  type BookingStatus,
  type ClientBooking,
} from '@/lib/bookings';
import { errorMessage } from '@/lib/error-messages';
import i18n from '@/i18n';
import { liveTexts } from '@/i18n/live';

export type ProviderBooking = {
  id: string;
  status: BookingStatus;
  // ISO date. The time of the visit.
  scheduledAt: string;
  address: string;
  description: string;
  // An urgent request: no slot while it is pending, then the arrival time the provider gave.
  urgent: boolean;
  // ISO date of the end of the job, null until the booking is COMPLETED.
  completedAt: string | null;
  // The phone is null when the client deleted their account.
  client: { id: string; name: string; phone: string | null };
  // null when the booking was made without a chosen service.
  service: ClientBooking['service'];
};

export type ProviderBookingsPage = {
  items: ProviderBooking[];
  page: number;
  limit: number;
  total: number;
};

// The two sections of the screen: the requests to answer, and the jobs that go on.
export type RequestSections = {
  requests: ProviderBooking[];
  active: ProviderBooking[];
};

const byVisit = (a: ProviderBooking, b: ProviderBooking): number =>
  new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();

// The urgent requests first, the one that has waited longest on top (its time is the moment it was sent),
// then the others by visit.
const urgentFirst = (a: ProviderBooking, b: ProviderBooking): number =>
  Number(b.urgent === true) - Number(a.urgent === true) || byVisit(a, b);

// New requests are the PENDING bookings; active jobs are the ACCEPTED and IN_PROGRESS ones. The
// soonest visit comes first in both, because that is the one to deal with first, except that the urgent
// requests are above the others.
export function requestSections(items: ProviderBooking[]): RequestSections {
  return {
    requests: items.filter((booking) => booking.status === 'PENDING').sort(urgentFirst),
    active: items
      .filter((booking) => booking.status === 'ACCEPTED' || booking.status === 'IN_PROGRESS')
      .sort(byVisit),
  };
}

// "Malek B.": the first name and the first letter of the last name, like the design. A single name stays
// as it is.
export function clientShortName(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'Client';
  if (words.length === 1) return words[0];
  const last = Array.from(words[words.length - 1])[0]?.toUpperCase() ?? '';
  return `${words[0]} ${last}.`;
}

// What a screen reader says for a card: the client, the service, when, where and the price.
export function requestSpoken(booking: ProviderBooking): string {
  const price = priceRange(booking);
  return [
    clientShortName(booking.client.name),
    serviceTitle(booking),
    bookingWhenText(booking),
    booking.address,
    price,
    STATUS_LABELS[booking.status],
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(', ');
}

export const REQUESTS_TITLE = 'Demandes';
export const REQUESTS_NEW_TITLE = 'Nouvelles demandes';
export const REQUESTS_ACTIVE_TITLE = 'Travaux en cours';
export const REQUESTS_NEW_BADGE = 'Nouveau';
export const REQUESTS_LOADING_LABEL = 'Chargement des demandes';
export const REQUESTS_EMPTY = {
  title: 'Aucune demande pour le moment',
  text: 'Les nouvelles demandes de vos clients apparaîtront ici.',
};
export const REQUESTS_NEW_EMPTY = 'Aucune nouvelle demande.';
export const FIELD_WHEN = 'Quand';
export const FIELD_PRICE = 'Prix';
export const FIELD_WHERE = 'Où';

// ---------- Accept and decline ----------

export type RequestAnswer = 'ACCEPTED' | 'DECLINED';

// PATCH /api/bookings/{id}/status: the same route as the cancel of the client.
export const answerPath = cancelPath;

// `arrivalAt` (ISO) is the time an urgent request is accepted for: the server needs it for that and for
// nothing else.
export function answerBody(
  answer: RequestAnswer,
  arrivalAt?: string,
): { status: RequestAnswer; arrivalAt?: string } {
  return arrivalAt === undefined ? { status: answer } : { status: answer, arrivalAt };
}

// ---------- Urgent requests ----------

// The texts of the urgent flow are in the dictionaries (group "urgent"), read in the current language.
export const urgentTexts = liveTexts({
  badge: 'urgent.badge',
  arrivalTitle: 'urgent.arrivalTitle',
  arrivalHint: 'urgent.arrivalHint',
  arrivalClose: 'buttons.close',
  slotTaken: 'urgent.slotTaken',
});

// The answer of a request that the sheet of the arrival time shows itself: the provider is already booked
// at the time that was chosen, so the sheet stays open and says so.
export type AnswerResult = 'SLOT_TAKEN' | void;

// The choices of arrival: in 30 minutes, 1 h, 1 h 30, 2 h and 3 h from now, rounded up to 5 minutes. The
// server takes any time from now to 12 hours ahead.
export const ARRIVAL_MINUTES = [30, 60, 90, 120, 180] as const;

export type ArrivalOption = Readonly<{ minutes: number; at: Date; time: string; label: string }>;

const FIVE_MINUTES = 5 * 60 * 1000;

export function arrivalLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return i18n.t('urgent.inMinutes', { minutes: rest });
  return rest === 0
    ? i18n.t('urgent.inHours', { hours })
    : i18n.t('urgent.inHoursMinutes', { hours, minutes: rest });
}

export function arrivalOptions(now: Date): ArrivalOption[] {
  return ARRIVAL_MINUTES.map((minutes) => {
    const at = new Date(
      Math.ceil((now.getTime() + minutes * 60 * 1000) / FIVE_MINUTES) * FIVE_MINUTES,
    );
    const time = `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`;
    return { minutes, at, time, label: `${arrivalLabel(minutes)} · ${time}` };
  });
}

export const arrivalConfirmLabel = (time: string): string => i18n.t('urgent.confirm', { time });

// Does the row change before the server has answered? An accept or a decline does, so the screen feels
// fast and comes back if the server refuses. An urgent accept does NOT: it can be refused because the
// arrival time is taken (409 SLOT_TAKEN), and the row must stay PENDING so the arrival sheet, which is
// only shown for a pending request, stays on the screen and can show that error.
export function changesBeforeAnswer(choice: RequestAnswer, arrivalAt?: string): boolean {
  return !(choice === 'ACCEPTED' && arrivalAt !== undefined);
}

// The list with one booking in another status. The list it is given is not changed.
export function applyStatus<T extends { id: string; status: BookingStatus }>(
  items: T[],
  id: string,
  status: BookingStatus,
): T[] {
  return items.map((item) => (item.id === id ? { ...item, status } : item));
}

export const ACCEPT_LABEL = 'Accepter';
export const DECLINE_LABEL = 'Refuser';
export const ACCEPT_SUCCESS = 'Demande acceptée.';
export const DECLINE_SUCCESS = 'Demande refusée.';
export const DECLINE_ALERT_TITLE = 'Refuser cette demande ?';
export const DECLINE_KEEP_LABEL = 'Garder la demande';

export function acceptAccessibilityLabel(booking: ProviderBooking): string {
  return `${ACCEPT_LABEL} la demande de ${clientShortName(booking.client.name)}`;
}

export function declineAccessibilityLabel(booking: ProviderBooking): string {
  return `${DECLINE_LABEL} la demande de ${clientShortName(booking.client.name)}`;
}

// The text of the confirmation before a decline: whose request, which service, when.
export function declineAlertMessage(booking: ProviderBooking): string {
  const when = bookingWhenText(booking);
  return `${clientShortName(booking.client.name)} · ${serviceTitle(booking)}${when ? `\n${when}` : ''}`;
}

// The answer failed because the request on screen is not the server's any more: read it again.
export function isOutdated(code: string): boolean {
  return code === 'INVALID_TRANSITION' || code === 'NOT_FOUND' || code === 'REQUEST_EXPIRED';
}

// The text of the toast when the answer failed, from the `code` of the ApiError.
export function answerErrorMessage(code: string): string {
  if (code === 'INVALID_TRANSITION') return 'Cette demande a déjà été traitée.';
  if (code === 'NOT_FOUND') return 'Demande introuvable.';
  if (code === 'REQUEST_EXPIRED') return 'Cette demande a expiré.';
  return errorMessage(code);
}

// ---------- Start and complete ----------

// The two moves of a job: ACCEPTED -> IN_PROGRESS (start) and IN_PROGRESS -> COMPLETED (complete).
export type JobAction = 'IN_PROGRESS' | 'COMPLETED';

// The move a job can make now, or null when its status has no button.
export function nextAction(status: BookingStatus): JobAction | null {
  if (status === 'ACCEPTED') return 'IN_PROGRESS';
  if (status === 'IN_PROGRESS') return 'COMPLETED';
  return null;
}

// Tunisia is at UTC+1 all year.
const TUNIS_OFFSET_MS = 60 * 60 * 1000;

// The day of a moment in Tunisia, "2026-12-22", whatever the time zone of the phone is.
const tunisDay = (date: Date): string =>
  new Date(date.getTime() + TUNIS_OFFSET_MS).toISOString().slice(0, 10);

// A job can be started from 00:00 (Tunisia time) of the day of the visit, not before.
export function canStartJob(booking: { scheduledAt: string }, now: Date = new Date()): boolean {
  const visit = new Date(booking.scheduledAt);
  return !Number.isNaN(visit.getTime()) && tunisDay(now) >= tunisDay(visit);
}

export const START_TOO_EARLY_HINT = 'Vous pourrez démarrer le jour du rendez-vous.';

export function jobBody(action: JobAction): { status: JobAction } {
  return { status: action };
}

export const START_LABEL = 'Démarrer';
export const COMPLETE_LABEL = 'Terminer';
export const START_SUCCESS = 'Travail démarré.';
export const COMPLETE_SUCCESS = 'Travail terminé.';
export const START_ALERT_TITLE = 'Démarrer ce travail ?';
export const COMPLETE_ALERT_TITLE = 'Terminer ce travail ?';
export const JOB_KEEP_LABEL = 'Pas maintenant';

export const JOB_LABELS: Record<JobAction, string> = {
  IN_PROGRESS: START_LABEL,
  COMPLETED: COMPLETE_LABEL,
};

export const JOB_ALERT_TITLES: Record<JobAction, string> = {
  IN_PROGRESS: START_ALERT_TITLE,
  COMPLETED: COMPLETE_ALERT_TITLE,
};

export const JOB_SUCCESS: Record<JobAction, string> = {
  IN_PROGRESS: START_SUCCESS,
  COMPLETED: COMPLETE_SUCCESS,
};

export function jobAccessibilityLabel(booking: ProviderBooking, action: JobAction): string {
  return `${JOB_LABELS[action]} le travail de ${clientShortName(booking.client.name)}`;
}

// The text of the confirmation: whose job, which service, when (same as the decline).
export const jobAlertMessage = declineAlertMessage;

// The text of the toast when the move failed, from the `code` of the ApiError.
export function jobErrorMessage(code: string): string {
  if (code === 'INVALID_TRANSITION') return 'Ce travail a déjà changé de statut.';
  if (code === 'NOT_FOUND') return 'Travail introuvable.';
  if (code === 'BOOKING_TOO_EARLY') return START_TOO_EARLY_HINT;
  return errorMessage(code);
}

// ---------- Counters ----------

export type BookingCounters = {
  pending: number;
  active: number;
  completedThisMonth: number;
};

// The three numbers at the top of the screen: the requests waiting, the jobs under way, and the jobs
// finished in the current month (by `completedAt`, in the time zone of the phone).
export function bookingCounters(items: ProviderBooking[], now: Date = new Date()): BookingCounters {
  const counters: BookingCounters = { pending: 0, active: 0, completedThisMonth: 0 };
  for (const booking of items) {
    if (booking.status === 'PENDING') {
      counters.pending += 1;
    } else if (booking.status === 'ACCEPTED' || booking.status === 'IN_PROGRESS') {
      counters.active += 1;
    } else if (booking.status === 'COMPLETED' && booking.completedAt !== null) {
      const done = new Date(booking.completedAt);
      if (done.getFullYear() === now.getFullYear() && done.getMonth() === now.getMonth()) {
        counters.completedThisMonth += 1;
      }
    }
  }
  return counters;
}

export const COUNTER_LABELS = {
  pending: 'En attente',
  active: 'En cours',
  completedThisMonth: 'Ce mois-ci',
} as const;

// The entries of the StatRow, in the order of the screen.
export function counterStats(counters: BookingCounters): { value: string; label: string }[] {
  return [
    { value: String(counters.pending), label: COUNTER_LABELS.pending },
    { value: String(counters.active), label: COUNTER_LABELS.active },
    { value: String(counters.completedThisMonth), label: COUNTER_LABELS.completedThisMonth },
  ];
}
