import type { BookingStatus, ReportStatus, Role } from '@/app/generated/prisma/client';
import { ownBookings } from '@/lib/booking/access';
import { prisma } from '@/lib/prisma';
import type { CreateReportInput } from '@/lib/validation/report';

import { notifyReportedPerson } from './dispute-notifications';
import { reportSelect, type ReportObject } from './serialize';

// A client or a provider reports a problem about one of their bookings (docs/api-contract.md,
// "Reports").

export type CreateReportResult =
  | { kind: 'created'; report: ReportObject }
  | { kind: 'booking-not-found' }
  | { kind: 'not-reportable' }
  | { kind: 'already-reported' };

// A report that an admin did not close yet.
const OPEN_STATUSES: ReportStatus[] = ['OPEN', 'IN_REVIEW'];

// A booking can be reported once it was accepted: while it is accepted or in progress, after it is
// completed, or cancelled after being accepted. A pending or declined request has nothing to report.
// The app shows its button with the same rule (canReport in mobile/src/lib/reports.ts).
function isReportable(booking: { status: BookingStatus; acceptedAt: Date | null }): boolean {
  if (booking.status === 'CANCELLED') return booking.acceptedAt !== null;
  return booking.status !== 'PENDING' && booking.status !== 'DECLINED';
}

// The booking is found with BOTH its id and the ownership filter of the caller (its client, or the
// provider it was sent to): a booking of somebody else is "not found", like one that does not exist. The author of the report is always the caller,
// never a value of the body. There is one OPEN report per person and booking: the booking row is
// locked while this is checked and the report written, so two requests at the same moment can not
// both create one.
export function createReport(
  user: { id: string; role: Role },
  input: CreateReportInput,
): Promise<CreateReportResult> {
  return prisma.$transaction(
    async (tx): Promise<CreateReportResult> => {
      const reporterId = user.id;
      const booking = await tx.booking.findFirst({
        where: { id: input.bookingId, ...ownBookings(user) },
        select: {
          id: true,
          status: true,
          acceptedAt: true,
          clientId: true,
          provider: { select: { userId: true } },
        },
      });
      if (booking === null) return { kind: 'booking-not-found' };
      if (!isReportable(booking)) return { kind: 'not-reportable' };

      await tx.$queryRaw`SELECT id FROM bookings WHERE id = ${booking.id} FOR UPDATE`;
      const open = await tx.report.findFirst({
        where: { reporterId, bookingId: booking.id, status: { in: OPEN_STATUSES } },
        select: { id: true },
      });
      if (open !== null) return { kind: 'already-reported' };

      const report = await tx.report.create({
        data: {
          reporterId,
          bookingId: booking.id,
          reason: input.reason,
          description: input.description,
        },
        select: reportSelect,
      });
      // The other person is told in the same transaction: they have 48 hours to give their version.
      await notifyReportedPerson(tx, { ...report, reporterId }, booking);
      return { kind: 'created', report };
    },
    { isolationLevel: 'ReadCommitted' },
  );
}
