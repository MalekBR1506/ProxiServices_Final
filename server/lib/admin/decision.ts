import type { ReportOutcome, ReportStatus } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { notifyDecision, respondentOf } from '@/lib/reports/dispute-notifications';
import type { DecisionInput } from '@/lib/validation/dispute';

import { logAdminAction } from './log';
import { applyWarning, type Effects } from './warnings';

// The decision of an admin on a report (M37 case file, docs/api-contract.md, "Report decision"): ONE
// outcome with a reason, in ONE transaction that closes the report, gives the warning if there is one,
// writes the admin log and tells both people. If one part fails, nothing changed.
//
//   NO_ACTION   closes the report as REJECTED;
//   WARNING     a normal warning (the steps of lib/admin/warning-rules.ts: 3 in 3 months = suspension);
//   CREDIT      a "geste commercial", only recorded (the app has no payment);
//   SUSPENSION  a serious warning: suspended until an admin lifts it.
// The last three close the report as RESOLVED.

const CLOSING_STATUS = {
  NO_ACTION: 'REJECTED',
  WARNING: 'RESOLVED',
  CREDIT: 'RESOLVED',
  SUSPENSION: 'RESOLVED',
} as const satisfies Record<ReportOutcome, ReportStatus>;

export type DecidedReport = {
  id: string;
  status: ReportStatus;
  outcome: ReportOutcome;
  adminNote: string;
  resolvedAt: Date;
};

export type DecideResult =
  | { kind: 'ok'; report: DecidedReport; effects: Effects | null }
  | { kind: 'not_found' }
  | { kind: 'conflict'; status: ReportStatus }
  | { kind: 'user_not_found' }
  | { kind: 'not_a_party' };

export function decideReport(
  reportId: string,
  input: DecisionInput,
  adminId: string,
  now: Date = new Date(),
): Promise<DecideResult> {
  return prisma.$transaction(async (tx): Promise<DecideResult> => {
    const report = await tx.report.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        status: true,
        reason: true,
        reporterId: true,
        booking: { select: { id: true, clientId: true, provider: { select: { userId: true } } } },
      },
    });
    if (report === null) return { kind: 'not_found' };
    if (report.status !== 'OPEN' && report.status !== 'IN_REVIEW') {
      return { kind: 'conflict', status: report.status };
    }

    const respondent = respondentOf(report.booking, report.reporterId);
    const warns = input.outcome === 'WARNING' || input.outcome === 'SUSPENSION';
    const target = input.userId ?? respondent;
    if (warns) {
      const isParty =
        target === report.booking.clientId || target === report.booking.provider.userId;
      if (!isParty) return { kind: 'not_a_party' };
      const user = await tx.user.findUnique({
        where: { id: target },
        select: { role: true, deletedAt: true },
      });
      if (user === null || user.deletedAt !== null || user.role === 'ADMIN') {
        return { kind: 'user_not_found' };
      }
    }

    const status = CLOSING_STATUS[input.outcome];
    // One conditional update: two admins who decide at the same moment can not both win.
    const { count } = await tx.report.updateMany({
      where: { id: reportId, status: report.status },
      data: { status, outcome: input.outcome, adminNote: input.reason, resolvedAt: now },
    });
    if (count === 0) {
      const latest = await tx.report.findUnique({
        where: { id: reportId },
        select: { status: true },
      });
      return latest ? { kind: 'conflict', status: latest.status } : { kind: 'not_found' };
    }

    let effects: Effects | null = null;
    if (warns) {
      const warned = await applyWarning(
        tx,
        adminId,
        target,
        {
          reportId,
          reason: report.reason,
          severity: input.outcome === 'SUSPENSION' ? 'SERIOUS' : 'NORMAL',
          note: input.reason,
        },
        now,
      );
      // The person and the report were checked above: anything else rolls the transaction back.
      if (warned.kind !== 'ok') throw new Error('The warning of a decision could not be given');
      effects = warned.effects;
    }

    await logAdminAction(tx, {
      adminId,
      action: 'REPORT_STATUS_CHANGED',
      targetType: 'REPORT',
      targetId: reportId,
      note: `${report.status} -> ${status}: ${input.outcome}: ${input.reason}`,
    });

    const people = [...new Set([report.reporterId, respondent])];
    await notifyDecision(
      tx,
      { id: reportId, bookingId: report.booking.id },
      people,
      input.outcome,
      input.reason,
    );

    return {
      kind: 'ok',
      report: {
        id: reportId,
        status,
        outcome: input.outcome,
        adminNote: input.reason,
        resolvedAt: now,
      },
      effects,
    };
  });
}
