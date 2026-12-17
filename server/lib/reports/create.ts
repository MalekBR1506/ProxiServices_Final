import type { ReportReason, ReportStatus } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { CreateReportInput } from '@/lib/validation/report';

// A client reports a problem about one of their bookings (docs/api-contract.md, "Reports").

// What the client gets back: only what they wrote and the status. No admin note, no author.
export type ReportObject = {
  id: string;
  bookingId: string;
  reason: ReportReason;
  message: string;
  status: ReportStatus;
  createdAt: Date;
};

const reportSelect = {
  id: true,
  bookingId: true,
  reason: true,
  message: true,
  status: true,
  createdAt: true,
} as const;

export type CreateReportResult =
  | { kind: 'created'; report: ReportObject }
  | { kind: 'booking-not-found' }
  | { kind: 'already-reported' };

// The code of a Prisma error that says "this value already exists" (a unique index).
function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
}

// The booking is found with BOTH its id and the id of the caller (`clientId`): a booking of somebody
// else is "not found", like one that does not exist. The author of the report is always the caller,
// never a value of the body. There is one report per client and booking: the unique index
// (reporterId, bookingId) decides, so two requests at the same moment can not both create one.
export async function createReport(
  reporterId: string,
  input: CreateReportInput,
): Promise<CreateReportResult> {
  const booking = await prisma.booking.findFirst({
    where: { id: input.bookingId, clientId: reporterId },
    select: { id: true },
  });
  if (booking === null) return { kind: 'booking-not-found' };

  try {
    const report = await prisma.report.create({
      data: {
        reporterId,
        bookingId: booking.id,
        reason: input.reason,
        message: input.message,
      },
      select: reportSelect,
    });
    return { kind: 'created', report };
  } catch (error) {
    if (isUniqueViolation(error)) return { kind: 'already-reported' };
    throw error;
  }
}
