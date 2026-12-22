import type { Prisma, ReportStatus } from '@/app/generated/prisma/client';
import { logAdminAction } from '@/lib/admin/log';
import {
  bookingPhotosSelect,
  serializeJobPhoto,
  type JobPhotoObject,
} from '@/lib/job-photos/service';
import { notifyReportStatusChanged } from '@/lib/notifications';
import { prisma } from '@/lib/prisma';
import {
  DEFAULT_LIMIT,
  type AdminReportsQuery,
  type RequestableStatus,
} from '@/lib/validation/report';

// The handling of the reports by an admin (docs/api-contract.md, "Admin" and "Reports"): the list and
// the change of status. Everything is counted and filtered by the database.

// From which statuses an admin can go to each status. A RESOLVED or REJECTED report is closed: it is
// in no list, so it can not be changed again. Anything else is a 409.
export const TRANSITIONS = {
  IN_REVIEW: ['OPEN'],
  RESOLVED: ['OPEN', 'IN_REVIEW'],
  REJECTED: ['OPEN', 'IN_REVIEW'],
} as const satisfies Record<RequestableStatus, readonly ReportStatus[]>;

// The only fields that are read. The password hash, the emails and the phones are not in the list, so
// they can not leave by mistake: the author, the client and the provider are only { id, name }.
const reportSelect = {
  id: true,
  reason: true,
  description: true,
  status: true,
  adminNote: true,
  resolvedAt: true,
  createdAt: true,
  updatedAt: true,
  reporter: { select: { id: true, name: true } },
  booking: {
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      client: { select: { id: true, name: true } },
      provider: { select: { id: true, user: { select: { name: true } } } },
      // The before / after photos of the job, public or not: the admin judges the report with them.
      photos: bookingPhotosSelect,
    },
  },
} satisfies Prisma.ReportSelect;

type ReportRow = Prisma.ReportGetPayload<{ select: typeof reportSelect }>;

export type AdminReport = {
  id: string;
  reason: ReportRow['reason'];
  description: string;
  status: ReportStatus;
  // What the admin wrote when handling it, and when it was closed (RESOLVED or REJECTED).
  adminNote: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  reporter: { id: string; name: string };
  booking: {
    id: string;
    status: ReportRow['booking']['status'];
    scheduledAt: Date;
    client: { id: string; name: string };
    provider: { id: string; name: string };
    photos: JobPhotoObject[];
  };
};

function toAdminReport(row: ReportRow): AdminReport {
  return {
    id: row.id,
    reason: row.reason,
    description: row.description,
    status: row.status,
    adminNote: row.adminNote,
    resolvedAt: row.resolvedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    reporter: row.reporter,
    booking: {
      id: row.booking.id,
      status: row.booking.status,
      scheduledAt: row.booking.scheduledAt,
      client: row.booking.client,
      provider: { id: row.booking.provider.id, name: row.booking.provider.user.name },
      photos: row.booking.photos.map(serializeJobPhoto),
    },
  };
}

// One page of reports, newest first (the id breaks ties, so a page never repeats or skips a report).
// Without a status, every report is listed. `counts` has the number of reports in each status.
export async function listReports(query: AdminReportsQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where: Prisma.ReportWhereInput = query.status ? { status: query.status } : {};

  const [total, groups, rows] = await Promise.all([
    prisma.report.count({ where }),
    // The number of reports in each status, whatever the filter: the chips of the screen show them.
    prisma.report.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.report.findMany({
      where,
      select: reportSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const counts: Record<ReportStatus, number> = { OPEN: 0, IN_REVIEW: 0, RESOLVED: 0, REJECTED: 0 };
  for (const group of groups) counts[group.status] = group._count._all;

  return { items: rows.map(toAdminReport), page, limit, total, counts };
}

export type ChangeReportResult =
  | { kind: 'ok'; report: AdminReport }
  | { kind: 'not_found' }
  | { kind: 'conflict'; status: ReportStatus };

// What is written in the note of the admin log: the change, then the words of the admin if any.
// "OPEN -> RESOLVED" or "IN_REVIEW -> REJECTED: the booking was not paid".
function logNote(from: ReportStatus, to: ReportStatus, note: string | undefined): string {
  const change = `${from} -> ${to}`;
  return note ? `${change}: ${note}` : change;
}

// Changes the status of a report for the admin `adminId`. The change is ONE conditional update ("set
// the status where the id matches and the status is still the one that was read"), so two admins who
// click at the same moment can not both win: the second one finds nothing to update and gets a 409.
//
// The update, the row of the admin log (REPORT_STATUS_CHANGED) and the notification of the author are
// in ONE transaction: if one can not be written, the status is not changed either (the error goes up
// and the route answers 500). A 404 or a 409 changes nothing, so it logs and notifies nothing.
export function changeReportStatus(
  id: string,
  to: RequestableStatus,
  note: string | undefined,
  adminId: string,
): Promise<ChangeReportResult> {
  const allowedFrom: readonly ReportStatus[] = TRANSITIONS[to];

  return prisma.$transaction(async (tx): Promise<ChangeReportResult> => {
    const current = await tx.report.findUnique({ where: { id }, select: { status: true } });
    if (current === null) return { kind: 'not_found' };
    if (!allowedFrom.includes(current.status)) return { kind: 'conflict', status: current.status };

    // A note replaces the previous one; a change without a note keeps it. A closed report gets its date.
    const closed = to === 'RESOLVED' || to === 'REJECTED';
    const { count } = await tx.report.updateMany({
      where: { id, status: current.status },
      data: {
        status: to,
        ...(note !== undefined && { adminNote: note }),
        ...(closed && { resolvedAt: new Date() }),
      },
    });
    if (count === 0) {
      // Another admin changed it between the read and the update: answer with what it is now.
      const latest = await tx.report.findUnique({ where: { id }, select: { status: true } });
      return latest ? { kind: 'conflict', status: latest.status } : { kind: 'not_found' };
    }

    await logAdminAction(tx, {
      adminId,
      action: 'REPORT_STATUS_CHANGED',
      targetType: 'REPORT',
      targetId: id,
      note: logNote(current.status, to, note),
    });

    const row = await tx.report.findUnique({ where: { id }, select: reportSelect });
    if (!row) return { kind: 'not_found' };

    await notifyReportStatusChanged(
      tx,
      { id, bookingId: row.booking.id, reporterId: row.reporter.id },
      to,
    );
    return { kind: 'ok', report: toAdminReport(row) };
  });
}
