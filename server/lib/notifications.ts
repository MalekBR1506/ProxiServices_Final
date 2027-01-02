import type { Prisma } from '@/app/generated/prisma/client';
import type { RequestableStatus as ReportChange } from '@/lib/validation/report';
import { authorName } from '@/lib/review/serialize';
import type { RequestableStatus } from '@/lib/validation/booking';

// In-app notifications (docs/api-contract.md, "Notifications"). Only the server creates them. The app
// builds its translated text from `type`; `title` and `body` are the French fallback.

export const NOTIFICATION_TYPES = [
  'BOOKING_REQUESTED',
  'BOOKING_ACCEPTED',
  'BOOKING_DECLINED',
  'BOOKING_STARTED',
  'BOOKING_COMPLETED',
  'BOOKING_CANCELLED',
  'BOOKING_EXPIRED',
  'REVIEW_RECEIVED',
  'REPORT_STATUS_CHANGED',
  'MESSAGE_RECEIVED',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

// The booking updates a user can turn off (User.notifyBookingUpdates). The others (new request,
// accepted, declined, cancelled) change what somebody has to do, so they are always sent.
const OPTIONAL_BOOKING_TYPES: ReadonlySet<NotificationType> = new Set([
  'BOOKING_STARTED',
  'BOOKING_COMPLETED',
]);

// What the notifications need from the database: a transaction client or the shared one. Written as
// the methods they call, so TypeScript does not compare the whole Prisma client type.
type NotificationDb = {
  user: {
    findUnique(args: {
      where: { id: string };
      select: { notifyMessages: true; notifyBookingUpdates: true };
    }): PromiseLike<{ notifyMessages: boolean; notifyBookingUpdates: boolean } | null>;
  };
  notification: {
    create(args: {
      data: {
        userId: string;
        type: string;
        title: string;
        body: string;
        data?: Prisma.InputJsonObject;
      };
    }): PromiseLike<unknown>;
  };
};

async function turnedOff(
  db: NotificationDb,
  userId: string,
  setting: 'notifyMessages' | 'notifyBookingUpdates',
) {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { notifyMessages: true, notifyBookingUpdates: true },
  });
  return user?.[setting] === false;
}

// Creates one notification for one user. Call it with the `tx` of the transaction that makes the
// change, so the change and its notification are saved together or not at all: no notification
// stays behind for a change that was undone, and none is lost for a change that was kept.
export async function notify(
  db: NotificationDb,
  userId: string,
  type: NotificationType,
  title: string,
  body: string,
  data?: Prisma.InputJsonObject,
): Promise<void> {
  await db.notification.create({
    data: { userId, type, title, body, data },
  });
}

// ---- Who is told, and what -------------------------------------------------------------------------

// The status a provider or a client asks for, and the notification it makes. The client is told what
// the provider did; the provider is told when the client cancels.
export const STATUS_NOTIFICATIONS = {
  ACCEPTED: { type: 'BOOKING_ACCEPTED', to: 'client' },
  DECLINED: { type: 'BOOKING_DECLINED', to: 'client' },
  IN_PROGRESS: { type: 'BOOKING_STARTED', to: 'client' },
  COMPLETED: { type: 'BOOKING_COMPLETED', to: 'client' },
  CANCELLED: { type: 'BOOKING_CANCELLED', to: 'provider' },
} as const satisfies Record<
  RequestableStatus,
  { type: NotificationType; to: 'client' | 'provider' }
>;

// The names that go in the texts. A client is shown as "Leila K." (the same rule as the reviews), a
// provider with the full name, as in the contract's example.
export type NotificationNames = { client: string; provider: string };

type Text = { title: string; body: string };

// "15:30": a moment in Tunisia time (UTC+1 all year), 24 hours.
export function tunisTime(moment: Date): string {
  const local = new Date(moment.getTime() + 60 * 60 * 1000);
  const two = (value: number) => String(value).padStart(2, '0');
  return `${two(local.getUTCHours())}:${two(local.getUTCMinutes())}`;
}

// What changes the text of an urgent request: it is said so, and an accepted one says when the provider
// arrives (`arrivalAt`, the time they gave).
export type UrgentText = { urgent?: boolean; arrivalAt?: Date };

// The French fallback text of a booking notification.
export function bookingNotificationText(
  type: Exclude<NotificationType, 'REVIEW_RECEIVED' | 'REPORT_STATUS_CHANGED' | 'MESSAGE_RECEIVED'>,
  names: NotificationNames,
  { urgent = false, arrivalAt }: UrgentText = {},
): Text {
  const client = authorName(names.client);
  switch (type) {
    case 'BOOKING_REQUESTED':
      if (urgent) {
        return { title: 'Demande urgente', body: `${client} a besoin de vous tout de suite.` };
      }
      return {
        title: 'Nouvelle demande',
        body: `${client} vous a envoyé une demande de réservation.`,
      };
    case 'BOOKING_ACCEPTED':
      if (urgent && arrivalAt) {
        return {
          title: 'Réservation acceptée',
          body: `${names.provider} a accepté votre demande urgente et arrive vers ${tunisTime(arrivalAt)}.`,
        };
      }
      return { title: 'Réservation acceptée', body: `${names.provider} a accepté votre demande.` };
    case 'BOOKING_DECLINED':
      return { title: 'Réservation refusée', body: `${names.provider} a refusé votre demande.` };
    case 'BOOKING_STARTED':
      return { title: 'Travail démarré', body: `${names.provider} a commencé le travail.` };
    case 'BOOKING_COMPLETED':
      return { title: 'Travail terminé', body: `${names.provider} a terminé le travail.` };
    case 'BOOKING_CANCELLED':
      return { title: 'Réservation annulée', body: `${client} a annulé la réservation.` };
    case 'BOOKING_EXPIRED':
      return {
        title: 'Demande expirée',
        body: `${names.provider} n'a pas répondu à temps. Réservez un autre prestataire.`,
      };
  }
}

// The French fallback text of a new review.
export function reviewNotificationText(clientName: string, rating: number): Text {
  return {
    title: 'Nouvel avis',
    body: `${authorName(clientName)} a laissé un avis de ${rating}/5.`,
  };
}

// The French fallback text of a report that an admin moved. The note of the admin is not in it: the
// reporter never sees it (GET /api/reports/mine leaves it out too).
const REPORT_TEXTS = {
  IN_REVIEW: {
    title: 'Signalement en cours d’examen',
    body: 'Notre équipe examine votre signalement.',
  },
  RESOLVED: { title: 'Signalement résolu', body: 'Votre signalement a été traité et clôturé.' },
  REJECTED: {
    title: 'Signalement rejeté',
    body: 'Votre signalement a été examiné et n’a pas été retenu.',
  },
} as const satisfies Record<ReportChange, Text>;

export function reportNotificationText(status: ReportChange): Text {
  return REPORT_TEXTS[status];
}

// The people of a booking, as the notifications need them.
export type BookingParties = {
  id: string;
  clientId: string;
  // The booking rows of the routes carry them: an urgent request, and its time (the arrival time once
  // it is accepted).
  urgent?: boolean;
  scheduledAt?: Date;
  client: { name: string };
  provider: { userId: string; user: { name: string } };
};

const names = (booking: BookingParties): NotificationNames => ({
  client: booking.client.name,
  provider: booking.provider.user.name,
});

// A client created a booking: tell the provider.
export function notifyBookingRequested(db: NotificationDb, booking: BookingParties) {
  const urgent = booking.urgent === true;
  const { title, body } = bookingNotificationText('BOOKING_REQUESTED', names(booking), { urgent });
  return notify(db, booking.provider.userId, 'BOOKING_REQUESTED', title, body, {
    bookingId: booking.id,
    ...(urgent ? { urgent: true } : {}),
  });
}

// A booking changed status: tell the other party (STATUS_NOTIFICATIONS), unless they turned this
// optional update off: then nothing is created, neither in the list nor on the phone.
export async function notifyStatusChanged(
  db: NotificationDb,
  booking: BookingParties,
  status: RequestableStatus,
) {
  const { type, to } = STATUS_NOTIFICATIONS[status];
  const urgent = booking.urgent === true;
  // The booking was already saved: its time is the arrival time that the provider gave.
  const { title, body } = bookingNotificationText(type, names(booking), {
    urgent,
    arrivalAt: booking.scheduledAt,
  });
  const userId = to === 'client' ? booking.clientId : booking.provider.userId;
  if (OPTIONAL_BOOKING_TYPES.has(type) && (await turnedOff(db, userId, 'notifyBookingUpdates'))) {
    return;
  }
  return notify(db, userId, type, title, body, {
    bookingId: booking.id,
    ...(urgent ? { urgent: true } : {}),
  });
}

// A request that nobody answered in time: tell the client.
export function notifyBookingExpired(db: NotificationDb, booking: BookingParties) {
  const { title, body } = bookingNotificationText('BOOKING_EXPIRED', names(booking));
  return notify(db, booking.clientId, 'BOOKING_EXPIRED', title, body, { bookingId: booking.id });
}

// One of the two parties of a booking wrote in its chat: tell the other one who, not what.
export async function notifyMessageReceived(
  db: NotificationDb,
  booking: BookingParties,
  senderId: string,
) {
  const fromClient = senderId === booking.clientId;
  const { client, provider } = names(booking);
  const sender = fromClient ? authorName(client) : provider;
  const userId = fromClient ? booking.provider.userId : booking.clientId;
  if (await turnedOff(db, userId, 'notifyMessages')) return;
  return notify(
    db,
    userId,
    'MESSAGE_RECEIVED',
    'Nouveau message',
    // Never the text of the message: a notification can be read on a locked phone.
    `Nouveau message de ${sender}`,
    { bookingId: booking.id },
  );
}

// A client reviewed a booking: tell the provider.
export function notifyReviewReceived(
  db: NotificationDb,
  review: { bookingId: string; rating: number },
  clientName: string,
  providerUserId: string,
) {
  const { title, body } = reviewNotificationText(clientName, review.rating);
  return notify(db, providerUserId, 'REVIEW_RECEIVED', title, body, {
    bookingId: review.bookingId,
  });
}

// An admin changed the status of a report: tell its author (the client or the provider), nobody else.
export function notifyReportStatusChanged(
  db: NotificationDb,
  report: { id: string; bookingId: string; reporterId: string },
  status: ReportChange,
) {
  const { title, body } = reportNotificationText(status);
  return notify(db, report.reporterId, 'REPORT_STATUS_CHANGED', title, body, {
    reportId: report.id,
    bookingId: report.bookingId,
  });
}
