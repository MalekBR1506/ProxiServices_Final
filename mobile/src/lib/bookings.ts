import type { Href } from 'expo-router';

import type { BadgeProps } from '@/components/ui';
import { errorMessage } from '@/lib/error-messages';
import type { AppLocale } from '@/lib/locale';

// What the client bookings screen needs (docs/api-contract.md, "The booking object" and "List my
// bookings"): the types of the API, the path of the list and the French texts of a row.
// The texts live here, in one place, so the language task (R9) can move them to i18n.

export type BookingStatus =
  | 'PENDING'
  | 'ACCEPTED'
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
  IN_PROGRESS: { variant: 'good', icon: 'tool' },
  COMPLETED: { variant: 'good', icon: 'check-circle' },
  DECLINED: { variant: 'neutral', icon: 'x' },
  CANCELLED: { variant: 'neutral', icon: 'x' },
  EXPIRED: { variant: 'neutral', icon: 'clock' },
};

// The filter of the screen: which statuses each chip shows, in the order of the life of a booking.
export type BookingTab =
  'pending' | 'accepted' | 'active' | 'done' | 'cancelled' | 'declined' | 'expired';

// The two lines of chips: what is still active, then what is finished. All seven are always shown.
export const BOOKING_TAB_ROWS: readonly (readonly BookingTab[])[] = [
  ['pending', 'accepted', 'active'],
  ['done', 'cancelled', 'declined', 'expired'],
];

export const BOOKING_TABS: readonly BookingTab[] = BOOKING_TAB_ROWS.flat();

const TAB_STATUSES: Record<BookingTab, readonly BookingStatus[]> = {
  pending: ['PENDING'],
  accepted: ['ACCEPTED'],
  active: ['IN_PROGRESS'],
  done: ['COMPLETED'],
  cancelled: ['CANCELLED'],
  declined: ['DECLINED'],
  expired: ['EXPIRED'],
};

export function filterBookings(items: ClientBooking[], tab: BookingTab): ClientBooking[] {
  const statuses = TAB_STATUSES[tab];
  return items.filter((booking) => statuses.includes(booking.status));
}

// The chip the screen opens on: the first one with a booking.
export function firstTab(items: ClientBooking[]): BookingTab {
  return BOOKING_TABS.find((tab) => filterBookings(items, tab).length > 0) ?? 'pending';
}

type TabTexts = { label: string; emptyTitle: string; emptyText: string };
export type BookingTabStrings = Record<BookingTab, TabTexts> & { filter: string };

// What a screen reader says for a chip: its name, its count and (by the chip itself) "selected".
export function tabSpoken(label: string, count: number): string {
  return `${label}, ${count}`;
}

export const BOOKING_TAB_STRINGS: Record<AppLocale, BookingTabStrings> = {
  fr: {
    filter: 'Filtrer les réservations',
    pending: {
      label: 'En attente',
      emptyTitle: 'Aucune demande en attente',
      emptyText: 'Les demandes sans réponse apparaîtront ici.',
    },
    accepted: {
      label: 'Acceptées',
      emptyTitle: 'Aucune réservation acceptée',
      emptyText: 'Vos prochains rendez-vous apparaîtront ici.',
    },
    active: {
      label: 'En cours',
      emptyTitle: 'Aucune intervention en cours',
      emptyText: 'Le travail commencé apparaîtra ici.',
    },
    done: {
      label: 'Terminées',
      emptyTitle: 'Aucune réservation terminée',
      emptyText: 'Les interventions terminées apparaîtront ici.',
    },
    cancelled: {
      label: 'Annulées',
      emptyTitle: 'Aucune réservation annulée',
      emptyText: 'Les réservations que vous avez annulées apparaîtront ici.',
    },
    declined: {
      label: 'Refusées',
      emptyTitle: 'Aucune réservation refusée',
      emptyText: 'Les demandes refusées par un artisan apparaîtront ici.',
    },
    expired: {
      label: 'Expirées',
      emptyTitle: 'Aucune demande expirée',
      emptyText: 'Les demandes restées sans réponse apparaîtront ici.',
    },
  },
  ar: {
    filter: 'تصفية الحجوزات',
    pending: {
      label: 'في الانتظار',
      emptyTitle: 'لا توجد طلبات في الانتظار',
      emptyText: 'ستظهر هنا الطلبات التي لم يتم الرد عليها.',
    },
    accepted: {
      label: 'مقبولة',
      emptyTitle: 'لا توجد حجوزات مقبولة',
      emptyText: 'ستظهر هنا مواعيدك القادمة.',
    },
    active: {
      label: 'جارية',
      emptyTitle: 'لا توجد أشغال جارية',
      emptyText: 'سيظهر هنا العمل الذي بدأ.',
    },
    done: {
      label: 'مكتملة',
      emptyTitle: 'لا توجد حجوزات مكتملة',
      emptyText: 'ستظهر هنا الأشغال المنتهية.',
    },
    cancelled: {
      label: 'ملغاة',
      emptyTitle: 'لا توجد حجوزات ملغاة',
      emptyText: 'ستظهر هنا الحجوزات التي ألغيتها.',
    },
    declined: {
      label: 'مرفوضة',
      emptyTitle: 'لا توجد حجوزات مرفوضة',
      emptyText: 'ستظهر هنا الطلبات التي رفضها الحرفي.',
    },
    expired: {
      label: 'انتهت',
      emptyTitle: 'لا توجد طلبات منتهية',
      emptyText: 'ستظهر هنا الطلبات التي بقيت بدون رد.',
    },
  },
  en: {
    filter: 'Filter bookings',
    pending: {
      label: 'Pending',
      emptyTitle: 'No pending request',
      emptyText: 'Requests waiting for an answer will appear here.',
    },
    accepted: {
      label: 'Accepted',
      emptyTitle: 'No accepted booking',
      emptyText: 'Your next appointments will appear here.',
    },
    active: {
      label: 'In progress',
      emptyTitle: 'No job in progress',
      emptyText: 'Work that has started will appear here.',
    },
    done: {
      label: 'Completed',
      emptyTitle: 'No completed booking',
      emptyText: 'Finished jobs will appear here.',
    },
    cancelled: {
      label: 'Cancelled',
      emptyTitle: 'No cancelled booking',
      emptyText: 'Bookings you cancelled will appear here.',
    },
    declined: {
      label: 'Declined',
      emptyTitle: 'No declined booking',
      emptyText: 'Requests declined by a tradesperson will appear here.',
    },
    expired: {
      label: 'Expired',
      emptyTitle: 'No expired request',
      emptyText: 'Requests that were never answered will appear here.',
    },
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

export const BOOKINGS_LOADING_LABEL = 'Chargement des réservations';

// ---------- Cancel ----------

// A client can cancel a booking that is still waiting or accepted (docs/bookings.md).
export function canCancel(status: BookingStatus): boolean {
  return status === 'PENDING' || status === 'ACCEPTED';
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
// provider); a client who has bookings but none in this chip only gets the text of the chip.
export function emptyContent(
  hasBookings: boolean,
  tab: BookingTab,
  locale: AppLocale = 'fr',
): { title: string; text: string; actionLabel?: string } {
  if (!hasBookings) return NO_BOOKINGS_EMPTY;
  const { emptyTitle, emptyText } = BOOKING_TAB_STRINGS[locale][tab];
  return { title: emptyTitle, text: emptyText };
}
