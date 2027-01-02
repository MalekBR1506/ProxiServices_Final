import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';

// The month agenda of a provider (GET /api/provider/agenda, docs/api-contract.md "Provider agenda"):
// the request, the French texts and the errors, without React, tested in __tests__/provider-agenda.test.ts.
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
  // Where the job is, with the same rule as the phone (null before the provider accepted it). The
  // position is null for a booking made before positions existed. Missing from an older server.
  address?: string | null;
  latitude?: number | null;
  longitude?: number | null;
}>;
export type AgendaDay = Readonly<{ date: string; count: number; bookings: AgendaBooking[] }>;
export type Agenda = Readonly<{ month: string; timeZone: string; days: AgendaDay[] }>;

export const agendaStrings = {
  title: 'Agenda',
  previous: 'Mois précédent',
  next: 'Mois suivant',
  weekdays: ['L', 'M', 'M', 'J', 'V', 'S', 'D'],
  loading: "Chargement de l'agenda",
  errorTitle: "L'agenda n'a pas pu être chargé",
  retry: 'Réessayer',
  failed: "L'agenda n'a pas pu être actualisé.",
  timeOffsFailed: 'Les jours de congé ne sont pas à jour.',
  legendTitle: 'Légende',
  legendLight: '1 à 2',
  legendMedium: '3 à 4',
  legendStrong: '5 et plus',
  legendTimeOff: 'Congé',
  noBooking: 'Aucune réservation',
  timeOffDay: 'Jour de congé',
  noService: 'Service non précisé',
  phone: 'Tél.',
  bookingsOf: (day: string) => `Réservations du ${day}`,
  cellLabel: (day: string, count: number, timeOff: boolean) =>
    `${day} : ${count === 0 ? 'aucune réservation' : count === 1 ? '1 réservation' : `${count} réservations`}${timeOff ? ', jour de congé' : ''}`,
} as const;

export const statusLabels: Record<BookingStatus, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Acceptée',
  DECLINED: 'Refusée',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée',
  CANCELLED: 'Annulée',
};

const STATUSES = Object.keys(statusLabels);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// A field that may be missing (an older server) or null, else of this type.
function isOptional(value: unknown, type: 'string' | 'number'): boolean {
  return value === undefined || value === null || typeof value === type;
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
    (value.serviceTitle === null || typeof value.serviceTitle === 'string') &&
    isOptional(value.address, 'string') &&
    isOptional(value.latitude, 'number') &&
    isOptional(value.longitude, 'number')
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
