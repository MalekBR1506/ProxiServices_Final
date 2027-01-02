import type {
  BookingStatus,
  ReportOutcome,
  ReportReason,
  ReportStatus,
  WarningSeverity,
} from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { respondentOf, responseDeadline } from '@/lib/reports/dispute-notifications';
import { photosOf } from '@/lib/reports/response';

import { logAdminAction } from './log';
import { windowStart } from './warning-rules';

// The evidence of a booking for the admin who handles a report (docs/api-contract.md, "Booking
// evidence"): what happened, who said what, and what the two people did before. An admin is not a
// participant, so this is the only way to read the chat and the dates of a booking. It is the case file
// of ONE report: it can only be opened for a booking that has that report, and every opening is written
// in the admin log (REPORT_OPENED: who, when, which report).
//
// The fields that come from pull requests that are not merged yet (the estimate, the final price, the
// "En route" time, the arrival time, the before / after photos) are `null` until they are; the route
// does not change when they arrive.

export const MAX_MESSAGES = 500;
const MAX_WARNINGS_LISTED = 5;

export type Actor = 'CLIENT' | 'PROVIDER';

export type TimelineEntry = {
  status: BookingStatus;
  at: Date;
  // Who made the change. null when the data does not say (a cancellation can come from either side).
  by: Actor | null;
};

export type PartyHistory = {
  userId: string;
  name: string;
  // Reports filed by the other side on any booking of this person.
  reportsAgainst: number;
  // Cancelled bookings of this person (the data does not say who cancelled).
  cancelledBookings: number;
  completedBookings: number;
  warnings: {
    total: number;
    inLast3Months: number;
    noShow: number;
    latest: { id: string; reason: ReportReason; severity: WarningSeverity; createdAt: Date }[];
  };
  // The average rating a provider received; null for a client.
  rating: { average: number; count: number } | null;
};

export type BookingEvidence = {
  booking: {
    id: string;
    status: BookingStatus;
    scheduledAt: Date;
    address: string;
    description: string;
    createdAt: Date;
    service: { id: string; title: string } | null;
  };
  client: { userId: string; name: string };
  provider: { userId: string; profileId: string; name: string };
  timeline: TimelineEntry[];
  messages: {
    id: string;
    sender: Actor;
    text: string;
    createdAt: Date;
    readAt: Date | null;
  }[];
  messagesTruncated: boolean;
  reports: {
    id: string;
    reason: ReportReason;
    status: ReportStatus;
    filedBy: Actor;
    createdAt: Date;
  }[];
  // The review of the client, if there is one.
  review: { rating: number; comment: string; createdAt: Date } | null;
  // The report that was opened, and the version of the person it is about.
  case: {
    reportId: string;
    respondent: { userId: string; side: Actor };
    // 48 hours after the creation of the report.
    responseDeadline: Date;
    response: { text: string; photos: string[]; createdAt: Date } | null;
    // NO_ANSWER: nothing was sent and the time is over (or the report was closed first).
    responseStatus: 'ANSWERED' | 'WAITING' | 'NO_ANSWER';
    // What the admin decided, null while the report is open.
    decision: { outcome: ReportOutcome; reason: string | null; at: Date } | null;
  };
  // From pull requests that are not merged: null until then.
  estimate: null;
  finalPrice: null;
  enRouteAt: null;
  arrivedAt: null;
  photos: null;
  history: { client: PartyHistory; provider: PartyHistory };
};

// The status changes we can date from the booking row, in order. PENDING is the creation; the
// terminal DECLINED or CANCELLED is dated by the last update of the row. Only the client can cancel
// (lib/booking/transitions.ts), so a cancellation is the client's.
export function buildTimeline(booking: {
  status: BookingStatus;
  createdAt: Date;
  acceptedAt: Date | null;
  startedAt: Date | null;
  completedAt: Date | null;
  updatedAt: Date;
}): TimelineEntry[] {
  const entries: TimelineEntry[] = [{ status: 'PENDING', at: booking.createdAt, by: 'CLIENT' }];
  if (booking.acceptedAt)
    entries.push({ status: 'ACCEPTED', at: booking.acceptedAt, by: 'PROVIDER' });
  if (booking.startedAt)
    entries.push({ status: 'IN_PROGRESS', at: booking.startedAt, by: 'PROVIDER' });
  if (booking.completedAt)
    entries.push({ status: 'COMPLETED', at: booking.completedAt, by: 'PROVIDER' });
  if (booking.status === 'DECLINED') {
    entries.push({ status: 'DECLINED', at: booking.updatedAt, by: 'PROVIDER' });
  }
  if (booking.status === 'CANCELLED') {
    entries.push({ status: 'CANCELLED', at: booking.updatedAt, by: 'CLIENT' });
  }
  return entries.sort((a, b) => a.at.getTime() - b.at.getTime());
}

async function historyOf(
  user: { id: string; name: string },
  side: Actor,
  profile: { id: string; ratingAvg: number; ratingCount: number } | null,
  now: Date,
): Promise<PartyHistory> {
  const bookingsOfUser =
    side === 'CLIENT' ? { clientId: user.id } : { providerId: profile?.id ?? '' };
  const [reportsAgainst, cancelled, completed, total, recent, noShow, latest] = await Promise.all([
    prisma.report.count({ where: { booking: bookingsOfUser, reporterId: { not: user.id } } }),
    prisma.booking.count({ where: { ...bookingsOfUser, status: 'CANCELLED' } }),
    prisma.booking.count({ where: { ...bookingsOfUser, status: 'COMPLETED' } }),
    prisma.userWarning.count({ where: { userId: user.id } }),
    prisma.userWarning.count({
      where: { userId: user.id, createdAt: { gte: windowStart(now) } },
    }),
    prisma.userWarning.count({ where: { userId: user.id, reason: 'NO_SHOW' } }),
    prisma.userWarning.findMany({
      where: { userId: user.id },
      select: { id: true, reason: true, severity: true, createdAt: true },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_WARNINGS_LISTED,
    }),
  ]);
  return {
    userId: user.id,
    name: user.name,
    reportsAgainst,
    cancelledBookings: cancelled,
    completedBookings: completed,
    warnings: { total, inLast3Months: recent, noShow, latest },
    rating:
      side === 'PROVIDER' && profile
        ? { average: profile.ratingAvg, count: profile.ratingCount }
        : null,
  };
}

// The evidence of a booking for one of its reports, or null when the booking does not exist or the
// report is not about it. Does NOT write the log: the route opens it with openCaseFile.
export async function getBookingEvidence(
  bookingId: string,
  reportId: string,
  now: Date = new Date(),
): Promise<BookingEvidence | null> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    select: {
      id: true,
      status: true,
      scheduledAt: true,
      address: true,
      description: true,
      createdAt: true,
      updatedAt: true,
      acceptedAt: true,
      startedAt: true,
      completedAt: true,
      clientId: true,
      client: { select: { id: true, name: true } },
      service: { select: { id: true, title: true } },
      provider: {
        select: {
          id: true,
          ratingAvg: true,
          ratingCount: true,
          user: { select: { id: true, name: true } },
        },
      },
      messages: {
        select: { id: true, senderId: true, text: true, createdAt: true, readAt: true },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        take: MAX_MESSAGES + 1,
      },
      reports: {
        select: {
          id: true,
          reason: true,
          status: true,
          reporterId: true,
          createdAt: true,
          outcome: true,
          adminNote: true,
          resolvedAt: true,
          response: { select: { text: true, photos: true, createdAt: true } },
        },
        orderBy: { createdAt: 'asc' },
      },
      review: { select: { rating: true, comment: true, createdAt: true } },
    },
  });
  if (booking === null) return null;
  const opened = booking.reports.find((report) => report.id === reportId);
  if (opened === undefined) return null;

  const [client, provider] = await Promise.all([
    historyOf(booking.client, 'CLIENT', null, now),
    historyOf(booking.provider.user, 'PROVIDER', booking.provider, now),
  ]);
  const truncated = booking.messages.length > MAX_MESSAGES;
  const senderOf = (userId: string): Actor => (userId === booking.clientId ? 'CLIENT' : 'PROVIDER');

  return {
    booking: {
      id: booking.id,
      status: booking.status,
      scheduledAt: booking.scheduledAt,
      address: booking.address,
      description: booking.description,
      createdAt: booking.createdAt,
      service: booking.service,
    },
    client: { userId: booking.client.id, name: booking.client.name },
    provider: {
      userId: booking.provider.user.id,
      profileId: booking.provider.id,
      name: booking.provider.user.name,
    },
    timeline: buildTimeline(booking),
    messages: booking.messages.slice(0, MAX_MESSAGES).map((message) => ({
      id: message.id,
      sender: senderOf(message.senderId),
      text: message.text,
      createdAt: message.createdAt,
      readAt: message.readAt,
    })),
    messagesTruncated: truncated,
    reports: booking.reports.map((report) => ({
      id: report.id,
      reason: report.reason,
      status: report.status,
      filedBy: senderOf(report.reporterId),
      createdAt: report.createdAt,
    })),
    review: booking.review,
    case: caseOf(booking, opened, now),
    estimate: null,
    finalPrice: null,
    enRouteAt: null,
    arrivedAt: null,
    photos: null,
    history: { client, provider },
  };
}

function caseOf(
  booking: { clientId: string; provider: { user: { id: string } } },
  report: {
    id: string;
    status: ReportStatus;
    reporterId: string;
    createdAt: Date;
    outcome: ReportOutcome | null;
    adminNote: string | null;
    resolvedAt: Date | null;
    response: { text: string; photos: unknown; createdAt: Date } | null;
  },
  now: Date,
): BookingEvidence['case'] {
  const userId = respondentOf(
    { clientId: booking.clientId, provider: { userId: booking.provider.user.id } },
    report.reporterId,
  );
  const deadline = responseDeadline(report.createdAt);
  const closed = report.status === 'RESOLVED' || report.status === 'REJECTED';
  const over = closed || now.getTime() > deadline.getTime();
  return {
    reportId: report.id,
    respondent: { userId, side: userId === booking.clientId ? 'CLIENT' : 'PROVIDER' },
    responseDeadline: deadline,
    response: report.response
      ? {
          text: report.response.text,
          photos: photosOf(report.response.photos as Parameters<typeof photosOf>[0]),
          createdAt: report.response.createdAt,
        }
      : null,
    responseStatus: report.response ? 'ANSWERED' : over ? 'NO_ANSWER' : 'WAITING',
    decision:
      report.outcome && report.resolvedAt
        ? { outcome: report.outcome, reason: report.adminNote, at: report.resolvedAt }
        : null,
  };
}

// Opens the case file of a report for an admin: writes REPORT_OPENED in the admin log (who, when,
// which report), then reads the evidence. null when the booking has no such report: nothing is logged
// and nothing is read, so an admin can not browse the chat of a booking that nobody reported.
export async function openCaseFile(
  bookingId: string,
  reportId: string,
  adminId: string,
  now: Date = new Date(),
): Promise<BookingEvidence | null> {
  const logged = await prisma.$transaction(async (tx) => {
    const report = await tx.report.findFirst({
      where: { id: reportId, bookingId },
      select: { id: true },
    });
    if (report === null) return false;
    await logAdminAction(tx, {
      adminId,
      action: 'REPORT_OPENED',
      targetType: 'REPORT',
      targetId: reportId,
      note: `case file of booking ${bookingId}`,
    });
    return true;
  });
  if (!logged) return null;
  return getBookingEvidence(bookingId, reportId, now);
}
