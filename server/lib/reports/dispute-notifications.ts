import type { ReportOutcome } from '@/app/generated/prisma/client';
import { notify, type NotificationDb } from '@/lib/notifications';

// The notifications of the case file (M37). Like the others they carry a key and params, so the app
// writes the text in the language of the user (`data.key` is a key of the dictionaries, `data.params`
// its values); `title` and `body` are the French fallback.

// The reported person has 48 hours, counted from the creation of the report, to give their version.
export const RESPONSE_WINDOW_HOURS = 48;
const HOUR_MS = 60 * 60 * 1000;

export function responseDeadline(reportCreatedAt: Date): Date {
  return new Date(reportCreatedAt.getTime() + RESPONSE_WINDOW_HOURS * HOUR_MS);
}

export type ReportedBooking = { clientId: string; provider: { userId: string } };

// The user a report is about: the other person of the booking than the author of the report.
export function respondentOf(booking: ReportedBooking, reporterId: string): string {
  return booking.clientId === reporterId ? booking.provider.userId : booking.clientId;
}

// A report was made about a booking: tell the other person, who can give their version within 48 hours.
//
// To call in the transaction that creates the report (lib/reports/create.ts), with its `tx`, so the
// report and its notification are saved together. Not called there yet: that file is not in this PR.
export async function notifyReportedPerson(
  db: NotificationDb,
  report: { id: string; bookingId: string; reporterId: string; createdAt: Date },
  booking: ReportedBooking,
): Promise<void> {
  const deadline = responseDeadline(report.createdAt).toISOString();
  await notify(
    db,
    respondentOf(booking, report.reporterId),
    'REPORT_RECEIVED',
    'Signalement sur une réservation',
    'Un signalement a été fait sur une de vos réservations. Vous avez 48 heures pour donner votre version.',
    {
      reportId: report.id,
      bookingId: report.bookingId,
      deadline,
      key: 'notifications.REPORT_RECEIVED',
      params: { hours: RESPONSE_WINDOW_HOURS },
    },
  );
}

const DECISION_TEXTS = {
  NO_ACTION: { title: 'Signalement clos', body: 'Aucune suite n’est donnée au signalement.' },
  WARNING: { title: 'Signalement traité', body: 'Un avertissement a été donné.' },
  CREDIT: { title: 'Signalement traité', body: 'Un geste commercial a été décidé.' },
  SUSPENSION: { title: 'Signalement traité', body: 'Un compte a été suspendu.' },
} as const satisfies Record<ReportOutcome, { title: string; body: string }>;

// An admin decided a report: tell both people the outcome and the reason (the same text for both).
export async function notifyDecision(
  db: NotificationDb,
  report: { id: string; bookingId: string },
  userIds: readonly string[],
  outcome: ReportOutcome,
  reason: string,
): Promise<void> {
  const { title, body } = DECISION_TEXTS[outcome];
  for (const userId of userIds) {
    await notify(db, userId, 'REPORT_DECIDED', title, `${body} Motif : ${reason}`, {
      reportId: report.id,
      bookingId: report.bookingId,
      outcome,
      key: `notifications.REPORT_DECIDED_${outcome}`,
      params: { reason },
    });
  }
}
