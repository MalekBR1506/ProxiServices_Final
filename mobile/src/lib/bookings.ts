// What the client bookings screen needs (docs/api-contract.md, "The booking object" and "List my
// bookings"): the types of the API, the path of the list and the French texts of a row.
// The texts live here, in one place, so the language task (R9) can move them to i18n.

export type BookingStatus =
  'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DECLINED' | 'CANCELLED';

export type ClientBooking = {
  id: string;
  status: BookingStatus;
  // ISO date. The time of the visit.
  scheduledAt: string;
  address: string;
  description: string;
  provider: { id: string; name: string };
  // null when the booking was made without a chosen service.
  service: { id: string; title: string; priceMin: string | null; priceMax: string | null } | null;
};

export type BookingsPage = {
  items: ClientBooking[];
  page: number;
  limit: number;
  total: number;
};

export const PAGE_SIZE = 20;

// GET /api/bookings: the bookings of the caller, latest visit first.
export function bookingsPath(page: number): string {
  return `/api/bookings?page=${page}&limit=${PAGE_SIZE}`;
}

// Adds the next page after the rows already shown. A booking that is already there (it moved to
// another page while the client was scrolling) is not added twice.
export function appendBookings(current: ClientBooking[], next: ClientBooking[]): ClientBooking[] {
  const known = new Set(current.map((booking) => booking.id));
  return [...current, ...next.filter((booking) => !known.has(booking.id))];
}

export function hasMoreBookings(shown: number, total: number): boolean {
  return shown < total;
}

export const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Acceptée',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée',
  DECLINED: 'Refusée',
  CANCELLED: 'Annulée',
};

const WEEKDAYS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'];
const MONTHS = [
  'janv.',
  'févr.',
  'mars',
  'avr.',
  'mai',
  'juin',
  'juil.',
  'août',
  'sept.',
  'oct.',
  'nov.',
  'déc.',
];

// "mer. 2 déc. · 09:30", in the time zone of the phone, 24 hours. An unreadable date gives "".
export function bookingWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${WEEKDAYS[date.getDay()]} ${date.getDate()} ${MONTHS[date.getMonth()]} · ${hours}:${minutes}`;
}

// The service of the booking, or the generic text when none was chosen.
export function serviceTitle(booking: ClientBooking): string {
  return booking.service?.title ?? 'Service à préciser';
}

// "45 DT" or "45 - 60 DT". Prices come as strings with three decimals ("45.000"): zeros at the end go
// away, and a price with real millimes keeps its three digits ("12,500"). null when there is no price.
export function priceRange(booking: ClientBooking): string | null {
  const service = booking.service;
  if (!service) return null;
  const low = formatDinars(service.priceMin);
  const high = formatDinars(service.priceMax);
  if (low === null && high === null) return null;
  if (low !== null && high !== null && low !== high) return `${low} - ${high} DT`;
  return `${low ?? high} DT`;
}

function formatDinars(value: string | null): string | null {
  if (value === null) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount)) return null;
  if (Number.isInteger(amount)) return String(amount);
  return amount.toFixed(3).replace('.', ',');
}

// What a screen reader says for a row: the provider, the service, when, and the status.
export function bookingSpoken(booking: ClientBooking): string {
  const price = priceRange(booking);
  return [
    booking.provider.name,
    serviceTitle(booking),
    bookingWhen(booking.scheduledAt),
    STATUS_LABELS[booking.status],
    price,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(', ');
}

export const BOOKINGS_EMPTY_TITLE = 'Aucune réservation';
export const BOOKINGS_EMPTY_TEXT = 'Vos réservations apparaîtront ici.';
export const BOOKINGS_LOADING_LABEL = 'Chargement des réservations';
export const BOOKINGS_MORE_LABEL = 'Afficher plus';
