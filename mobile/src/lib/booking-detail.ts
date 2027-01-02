// What the booking detail screen needs (docs/api-contract.md, "Get one booking"): the booking, the
// history of its statuses built from its dates, the links that call and open the maps, and the French
// texts. The date and price formats come from lib/bookings.ts.

import type { Href } from 'expo-router';

import { errorMessage } from '@/lib/error-messages';
import i18n from '@/i18n';
import type { BookingStatus } from '@/lib/bookings';
import type { ProviderBooking } from '@/lib/provider-bookings';

export type BookingParty = { id: string; name: string; phone: string | null };

// A booking as GET /api/bookings/{id} sends it: what the provider list has, plus the other party and
// the dates of the lifecycle.
export type BookingDetail = ProviderBooking & {
  createdAt: string;
  updatedAt: string;
  acceptedAt: string | null;
  onTheWayAt: string | null;
  startedAt: string | null;
  provider: BookingParty;
  categorySlug: string | null;
};

export type BookingDetailResponse = { booking: BookingDetail };

// GET /api/bookings/{id}
export function bookingDetailPath(id: string): string {
  return `/api/bookings/${encodeURIComponent(id)}`;
}

// The route of the screen: app/(app)/booking/[id].tsx.
export function bookingDetailHref(id: string): Href {
  return { pathname: '/booking/[id]', params: { id } };
}

// ---------- History ----------

export type HistoryState = 'done' | 'current' | 'todo';

export type HistoryStep = {
  key: string;
  label: string;
  // ISO date, or null for a step that has not happened yet.
  at: string | null;
  state: HistoryState;
};

type Dates = Pick<
  BookingDetail,
  'status' | 'createdAt' | 'updatedAt' | 'acceptedAt' | 'onTheWayAt' | 'startedAt' | 'completedAt'
>;

// The normal road of a booking, in order.
const ROAD: readonly { status: BookingStatus; label: string; date: keyof Dates }[] = [
  { status: 'PENDING', label: 'Demande envoyée', date: 'createdAt' },
  { status: 'ACCEPTED', label: 'Demande acceptée', date: 'acceptedAt' },
  {
    status: 'ON_THE_WAY',
    // In the dictionary, so it follows the language of the app.
    get label() {
      return i18n.t('onTheWay.step');
    },
    date: 'onTheWayAt',
  },
  { status: 'IN_PROGRESS', label: 'Travail démarré', date: 'startedAt' },
  { status: 'COMPLETED', label: 'Travail terminé', date: 'completedAt' },
];

const ENDED_LABELS = {
  DECLINED: 'Demande refusée',
  CANCELLED: 'Réservation annulée',
  EXPIRED: 'Demande expirée',
} as const;

// The client gives their number to the provider only once the request is accepted.
export function canShowClientPhone(status: BookingStatus): boolean {
  return (
    status === 'ACCEPTED' ||
    status === 'ON_THE_WAY' ||
    status === 'IN_PROGRESS' ||
    status === 'COMPLETED'
  );
}

export const PHONE_AFTER_ACCEPT = 'Le numéro s’affiche après acceptation.';

// The steps of the booking from its dates. A booking that goes on shows the steps still to come, greyed;
// a declined or cancelled one stops at its end (the server has no date for it: `updatedAt` is the day
// of the change, because a booking that ended does not change again).
export function historySteps(booking: Dates): HistoryStep[] {
  const { status } = booking;
  if (status === 'DECLINED' || status === 'CANCELLED' || status === 'EXPIRED') {
    const steps: HistoryStep[] = [
      { key: 'PENDING', label: ROAD[0].label, at: booking.createdAt, state: 'done' },
    ];
    // A booking cancelled after it was accepted keeps that step.
    if (booking.acceptedAt !== null) {
      steps.push({ key: 'ACCEPTED', label: ROAD[1].label, at: booking.acceptedAt, state: 'done' });
    }
    // ... and the one where the provider had left.
    if (booking.onTheWayAt !== null) {
      steps.push({
        key: 'ON_THE_WAY',
        label: ROAD[2].label,
        at: booking.onTheWayAt,
        state: 'done',
      });
    }
    steps.push({
      key: status,
      label: ENDED_LABELS[status],
      at: booking.updatedAt,
      state: 'current',
    });
    return steps;
  }
  const reached = ROAD.findIndex((step) => step.status === status);
  // "En route" is optional: a provider can start straight from ACCEPTED. When they did, the step is not
  // shown (it would stay empty for ever).
  const road = ROAD.filter(
    (step, index) =>
      step.status !== 'ON_THE_WAY' || booking.onTheWayAt !== null || index >= reached,
  );
  const position = road.findIndex((step) => step.status === status);
  return road.map((step, index) => {
    if (index > position) return { key: step.status, label: step.label, at: null, state: 'todo' };
    const at = booking[step.date] as string | null;
    return {
      key: step.status,
      label: step.label,
      at,
      // A finished job has nothing left to do: its last step is filled like the others.
      state: index === position && status !== 'COMPLETED' ? 'current' : 'done',
    };
  });
}

// ---------- Links ----------

// "+216 22 123 456" -> "tel:+21622123456". null when there is no number to call.
export function telUrl(phone: string | null): string | null {
  if (phone === null) return null;
  const digits = phone.replace(/[^\d+]/g, '');
  return /\d/.test(digits) ? `tel:${digits}` : null;
}

// The phone number as Tunisians read it: "+216 22 123 456". Any other number stays as it is.
export function phoneLabel(phone: string): string {
  const match = /^\+216(\d{2})(\d{3})(\d{3})$/.exec(phone.replace(/\s/g, ''));
  return match ? `+216 ${match[1]} ${match[2]} ${match[3]}` : phone;
}

// A search in the maps app of the phone (works on Android and on iPhone, and in a browser).
export function mapsUrl(address: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.trim())}`;
}

// ---------- Texts ----------

export const DETAIL_TITLE = 'Détail de la réservation';
export const DETAIL_LOADING_LABEL = 'Chargement de la réservation';
export const BACK_LABEL = 'Retour';
export const SECTION_CLIENT = 'Client';
export const SECTION_PROVIDER = 'Artisan';
export const SECTION_ADDRESS = 'Adresse';
export const SECTION_WHEN = 'Quand';
export const SECTION_PRICE = 'Prix';
export const SECTION_DESCRIPTION = 'Description';
export const SECTION_HISTORY = 'Historique';
export const CALL_LABEL = 'Appeler';
export const MAPS_LABEL = 'Ouvrir la carte';
export const HISTORY_TODO = 'À venir';
export const OPEN_FAILED = "Impossible d'ouvrir cette application sur ce téléphone.";

export function callAccessibilityLabel(name: string): string {
  return `${CALL_LABEL} ${name}`;
}

export function detailAccessibilityLabel(booking: { client: { name: string } }): string {
  return `Voir le détail de la réservation de ${booking.client.name}`;
}

// The text of an error of the detail screen, from the `code` of the ApiError.
export function detailErrorMessage(code: string): string {
  if (code === 'NOT_FOUND') return 'Cette réservation est introuvable.';
  return errorMessage(code);
}
