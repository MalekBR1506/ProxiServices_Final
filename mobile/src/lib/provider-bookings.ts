// What the provider requests screen needs (docs/api-contract.md, "The booking object"): the booking as a
// provider sees it, the two sections of the screen and the French texts of a card. The labels, the
// badges, the date and the price come from lib/bookings.ts (task I7).

import {
  bookingWhen,
  priceRange,
  serviceTitle,
  STATUS_LABELS,
  type BookingStatus,
  type ClientBooking,
} from '@/lib/bookings';

export type ProviderBooking = {
  id: string;
  status: BookingStatus;
  // ISO date. The time of the visit.
  scheduledAt: string;
  address: string;
  description: string;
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

// New requests are the PENDING bookings; active jobs are the ACCEPTED and IN_PROGRESS ones. The
// soonest visit comes first in both, because that is the one to deal with first.
export function requestSections(items: ProviderBooking[]): RequestSections {
  return {
    requests: items.filter((booking) => booking.status === 'PENDING').sort(byVisit),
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
    bookingWhen(booking.scheduledAt),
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
