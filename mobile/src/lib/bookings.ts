import type { Href } from 'expo-router';

import type { BadgeProps } from '@/components/ui';
import { errorMessage } from '@/lib/error-messages';
import i18n from '@/i18n';

// What the client bookings screen needs (docs/api-contract.md, "The booking object" and "List my
// bookings"): the types of the API, the path of the list and the French texts of a row.
// The texts live here, in one place, so the language task (R9) can move them to i18n.

export type BookingStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'ON_THE_WAY'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'DECLINED'
  | 'CANCELLED'
  // Nobody answered the request in time.
  | 'EXPIRED';

export type ClientBooking = {
  id: string;
  status: BookingStatus;
  // ISO date. The time of the visit.
  scheduledAt: string;
  // Null while the provider has not accepted (canReport reads it).
  acceptedAt?: string | null;
  // The minutes the provider gave when they left, null without a time (only for ON_THE_WAY).
  etaMinutes?: number | null;
  address: string;
  description: string;
  provider: { id: string; name: string };
  // The slug of the trade of the booking, to search for another provider.
  categorySlug: string | null;
  // The review of the client, or null while there is none.
  review: { id: string } | null;
  // null when the booking was made without a chosen service.
  service: { id: string; title: string; priceMin: string | null; priceMax: string | null } | null;
};

export type BookingsPage = {
  items: ClientBooking[];
  page: number;
  limit: number;
  total: number;
};

// The biggest page the API gives. The screen loads every page, so each tab of the filter is complete.
export const PAGE_SIZE = 50;

// GET /api/bookings: the bookings of the caller, latest visit first.
export function bookingsPath(page: number): string {
  return `/api/bookings?page=${page}&limit=${PAGE_SIZE}`;
}

// Adds the next page after the rows already shown. A booking that is already there (it moved to
// another page while the client was scrolling) is not added twice.
export function appendBookings<T extends { id: string }>(current: T[], next: T[]): T[] {
  const known = new Set(current.map((booking) => booking.id));
  return [...current, ...next.filter((booking) => !known.has(booking.id))];
}

export function hasMoreBookings(shown: number, total: number): boolean {
  return shown < total;
}

export const STATUS_LABELS: Record<BookingStatus, string> = {
  PENDING: 'En attente',
  ACCEPTED: 'Acceptée',
  // In the dictionary, so it follows the language of the app.
  get ON_THE_WAY() {
    return i18n.t('onTheWay.status');
  },
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminée',
  DECLINED: 'Refusée',
  CANCELLED: 'Annulée',
  EXPIRED: 'Expirée',
};

// The badge of a status: the kit has no "info" colour, so a booking that is accepted or under way is
// "good" (the work is going to happen), a waiting one is "warning", and a booking that will not happen
// is "neutral". Every badge has a word and an icon, so the colour is never the only signal.
export const STATUS_BADGES: Record<
  BookingStatus,
  { variant: NonNullable<BadgeProps['variant']>; icon: NonNullable<BadgeProps['icon']> }
> = {
  PENDING: { variant: 'warning', icon: 'clock' },
  ACCEPTED: { variant: 'good', icon: 'check-circle' },
  ON_THE_WAY: { variant: 'good', icon: 'navigation' },
  IN_PROGRESS: { variant: 'good', icon: 'tool' },
  COMPLETED: { variant: 'good', icon: 'check-circle' },
  DECLINED: { variant: 'neutral', icon: 'x' },
  CANCELLED: { variant: 'neutral', icon: 'x' },
  EXPIRED: { variant: 'neutral', icon: 'clock' },
};

// The filter of the screen: which statuses each tab shows.
export type BookingTab = 'upcoming' | 'done' | 'cancelled';

export const BOOKING_TABS: readonly { value: BookingTab; label: string }[] = [
  { value: 'upcoming', label: 'À venir' },
  { value: 'done', label: 'Terminées' },
  { value: 'cancelled', label: 'Annulées' },
];

const TAB_STATUSES: Record<BookingTab, readonly BookingStatus[]> = {
  upcoming: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'],
  done: ['COMPLETED'],
  cancelled: ['CANCELLED', 'DECLINED', 'EXPIRED'],
};

export function filterBookings(items: ClientBooking[], tab: BookingTab): ClientBooking[] {
  const statuses = TAB_STATUSES[tab];
  return items.filter((booking) => statuses.includes(booking.status));
}

export const TAB_EMPTY: Record<BookingTab, { title: string; text: string }> = {
  upcoming: {
    title: 'Aucune réservation à venir',
    text: 'Vos prochaines réservations apparaîtront ici.',
  },
  done: {
    title: 'Aucune réservation terminée',
    text: 'Les interventions terminées apparaîtront ici.',
  },
  cancelled: {
    title: 'Aucune réservation annulée',
    text: 'Les réservations annulées, refusées ou expirées apparaîtront ici.',
  },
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
export function serviceTitle(booking: Pick<ClientBooking, 'service'>): string {
  return booking.service?.title ?? 'Service à préciser';
}

// "45 DT" or "45 - 60 DT". Prices come as strings with three decimals ("45.000"): zeros at the end go
// away, and a price with real millimes keeps its three digits ("12,500"). null when there is no price.
export function priceRange(booking: Pick<ClientBooking, 'service'>): string | null {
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
// "Arrivée estimée dans 15 min" for a provider who is on the way, or null when the status is another
// one or the provider left without a time (no position, or no point for the client).
export function etaText(booking: {
  status: BookingStatus;
  etaMinutes?: number | null;
}): string | null {
  if (booking.status !== 'ON_THE_WAY') return null;
  const minutes = booking.etaMinutes;
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes < 1) return null;
  return i18n.t('onTheWay.eta', { minutes: Math.round(minutes) });
}

export function bookingSpoken(booking: ClientBooking): string {
  const price = priceRange(booking);
  return [
    booking.provider.name,
    serviceTitle(booking),
    bookingWhen(booking.scheduledAt),
    STATUS_LABELS[booking.status],
    etaText(booking),
    price,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(', ');
}

export const BOOKINGS_LOADING_LABEL = 'Chargement des réservations';
export const BOOKINGS_FILTER_LABEL = 'Filtrer les réservations';

// ---------- Cancel ----------

// A client can cancel a booking that is still waiting, accepted or with the provider on the way (docs/bookings.md).
export function canCancel(status: BookingStatus): boolean {
  return status === 'PENDING' || status === 'ACCEPTED' || status === 'ON_THE_WAY';
}

// PATCH /api/bookings/{id}/status
export function cancelPath(id: string): string {
  return `/api/bookings/${encodeURIComponent(id)}/status`;
}

export const CANCEL_BODY = { status: 'CANCELLED' } as const;

export const CANCEL_LABEL = 'Annuler la réservation';
export const CANCEL_KEEP_LABEL = 'Garder la réservation';
export const CANCEL_ALERT_TITLE = 'Annuler cette réservation ?';
export const CANCEL_SUCCESS = 'Réservation annulée.';

// The text of the confirmation: which booking is going to be cancelled.
export function cancelAlertMessage(booking: ClientBooking): string {
  const when = bookingWhen(booking.scheduledAt);
  return `${booking.provider.name} · ${serviceTitle(booking)}${when ? `\n${when}` : ''}`;
}

// The text of the toast when the cancel failed, from the `code` of the ApiError.
export function cancelErrorMessage(code: string): string {
  if (code === 'INVALID_TRANSITION') return 'Cette réservation ne peut plus être annulée.';
  if (code === 'NOT_FOUND') return 'Réservation introuvable.';
  return errorMessage(code);
}

// ---------- Review ----------

// A finished booking that has no review yet can be reviewed by the client.
export function canReview(booking: ClientBooking): boolean {
  return booking.status === 'COMPLETED' && booking.review === null;
}

// The review screen, route /review/[bookingId]. The cast: the typed routes file is generated by Expo
// and is not there in CI.
export function reviewHref(bookingId: string): Href {
  return {
    pathname: '/review/[bookingId]',
    params: { bookingId },
  } as unknown as Href;
}

export const REVIEW_LABEL = 'Laisser un avis';

export function reviewAccessibilityLabel(booking: ClientBooking): string {
  return `${REVIEW_LABEL} pour ${booking.provider.name}`;
}

// ---------- Book another provider ----------

export const BOOK_AGAIN_LABEL = 'Réserver un autre prestataire';

// The search tab, on the trade of the booking when it is known.
export function bookAgainHref(booking: { categorySlug: string | null }): Href {
  return booking.categorySlug === null
    ? '/search'
    : { pathname: '/search', params: { category: booking.categorySlug } };
}

// ---------- Empty state ----------

export const NO_BOOKINGS_EMPTY = {
  title: 'Aucune réservation',
  text: 'Vos réservations apparaîtront ici.',
  actionLabel: 'Trouver un artisan',
};

// What an empty list says. A client with no booking at all gets the button that fixes it (search for a
// provider); a client who has bookings but none in this tab only gets the text of the tab.
export function emptyContent(
  hasBookings: boolean,
  tab: BookingTab,
): { title: string; text: string; actionLabel?: string } {
  return hasBookings ? TAB_EMPTY[tab] : NO_BOOKINGS_EMPTY;
}
