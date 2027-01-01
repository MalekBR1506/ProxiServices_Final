import { appT, liveTexts, type Translate } from '@/i18n/live';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import { WEEK_ORDER } from '@/lib/schedule';

// The month agenda of a provider (GET /api/provider/agenda, docs/api-contract.md "Provider agenda"):
// the request, the texts and the errors, without React, tested in __tests__/provider-agenda.test.ts.
// The calendar logic is in lib/agenda.ts.

export type BookingStatus =
  'PENDING' | 'ACCEPTED' | 'DECLINED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';

export type AgendaBooking = Readonly<{
  id: string;
  scheduledAt: string;
  status: BookingStatus;
  clientName: string;
  // The phone of the client, only for an accepted booking (the server sends null for the others).
  clientPhone: string | null;
  serviceTitle: string | null;
}>;
export type AgendaDay = Readonly<{ date: string; count: number; bookings: AgendaBooking[] }>;
export type Agenda = Readonly<{ month: string; timeZone: string; days: AgendaDay[] }>;

// The texts of the agenda, in the dictionaries (provider.agenda in fr/ar/en.json). A component reads them
// with the `t` of useTranslation() (textsWith(t, agendaKeys)); the code here and the tests read
// agendaStrings, which looks up the current language each time.
export const agendaKeys = {
  title: 'provider.agenda.title',
  previous: 'provider.agenda.previous',
  next: 'provider.agenda.next',
  loading: 'provider.agenda.loading',
  errorTitle: 'provider.agenda.errorTitle',
  retry: 'provider.agenda.retry',
  failed: 'provider.agenda.failed',
  timeOffsFailed: 'provider.agenda.timeOffsFailed',
  legendTitle: 'provider.agenda.legendTitle',
  legendLight: 'provider.agenda.legendLight',
  legendMedium: 'provider.agenda.legendMedium',
  legendStrong: 'provider.agenda.legendStrong',
  legendTimeOff: 'provider.agenda.legendTimeOff',
  noBooking: 'provider.agenda.noBooking',
  timeOffDay: 'provider.agenda.timeOffDay',
  noService: 'provider.agenda.noService',
  phone: 'provider.agenda.phone',
} as const;

export const agendaStrings = Object.assign(liveTexts(agendaKeys), {
  bookingsOf: (day: string, t: Translate = appT) => t('provider.agenda.bookingsOf', { day }),
  // "lun. 21 déc. 2026 : 3 réservations, jour de congé": what a screen reader says for a day.
  cellLabel: (day: string, count: number, timeOff: boolean, t: Translate = appT) => {
    const bookings =
      count === 0 ? t('provider.agenda.cellNone') : t('provider.agenda.bookingCount', { count });
    return t(timeOff ? 'provider.agenda.cellTimeOff' : 'provider.agenda.cell', { day, bookings });
  },
});

// The header of the grid, Monday first: "L M M J V S D" (the letters are in provider.dates).
export function weekdayLetters(t: Translate = appT): string[] {
  return WEEK_ORDER.map((weekday) => t(`provider.dates.weekdayLetters.${weekday}`));
}

export const statusKeys: Record<BookingStatus, string> = {
  PENDING: 'provider.agenda.status.PENDING',
  ACCEPTED: 'provider.agenda.status.ACCEPTED',
  DECLINED: 'provider.agenda.status.DECLINED',
  IN_PROGRESS: 'provider.agenda.status.IN_PROGRESS',
  COMPLETED: 'provider.agenda.status.COMPLETED',
  CANCELLED: 'provider.agenda.status.CANCELLED',
};

export const statusLabels: Record<BookingStatus, string> = liveTexts(statusKeys);

const STATUSES = Object.keys(statusLabels);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function isAgendaBooking(value: unknown): value is AgendaBooking {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.scheduledAt === 'string' &&
    typeof value.status === 'string' &&
    STATUSES.includes(value.status) &&
    typeof value.clientName === 'string' &&
    (value.clientPhone === null || typeof value.clientPhone === 'string') &&
    (value.serviceTitle === null || typeof value.serviceTitle === 'string')
  );
}

export function isAgendaDay(value: unknown): value is AgendaDay {
  return (
    isRecord(value) &&
    typeof value.date === 'string' &&
    typeof value.count === 'number' &&
    Array.isArray(value.bookings) &&
    value.bookings.every(isAgendaBooking)
  );
}

export async function fetchAgenda(month: string, signal?: AbortSignal): Promise<Agenda> {
  const answer = await api.get<{ month?: unknown; timeZone?: unknown; days?: unknown }>(
    `/api/provider/agenda?month=${encodeURIComponent(month)}`,
    { signal },
  );
  if (!Array.isArray(answer?.days) || !answer.days.every(isAgendaDay)) {
    throw new ApiError({ status: 200, code: 'INVALID_RESPONSE', message: 'Invalid response.' });
  }
  return { month, timeZone: 'Africa/Tunis', days: answer.days };
}

// A failed load of the agenda.
export function agendaErrorMessage(error: unknown): string {
  return errorMessage(error instanceof ApiError ? error.code : undefined);
}
