import type { Prisma, ReportReason, WarningSeverity } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { logAdminAction } from './log';
import { isSuspended, later, warningSteps, windowStart } from './warning-rules';

// Warnings (M37): an admin warns a user after a report, the server applies the steps (ranking
// penalty, suspension, confirmation of each booking) and writes everything in the admin log, in ONE
// transaction: if one part fails, nothing changed.

export type Effects = {
  warningsInLast3Months: number;
  suspendedUntil: Date | null;
  suspendedIndefinitely: boolean;
  rankingPenaltyUntil: Date | null;
  confirmEachBooking: boolean;
};

export type WarningItem = {
  id: string;
  userId: string;
  reportId: string;
  reason: ReportReason;
  severity: WarningSeverity;
  note: string | null;
  createdAt: Date;
  admin: { id: string; name: string };
};

const warningSelect = {
  id: true,
  userId: true,
  reportId: true,
  reason: true,
  severity: true,
  note: true,
  createdAt: true,
  admin: { select: { id: true, name: true } },
} satisfies Prisma.UserWarningSelect;

export type GiveWarningResult =
  | { kind: 'ok'; warning: WarningItem; effects: Effects }
  | { kind: 'user_not_found' }
  | { kind: 'report_not_found' }
  | { kind: 'not_a_party' };

type WarningInput = {
  reportId: string;
  reason: ReportReason;
  severity: WarningSeverity;
  note?: string;
};

// The person must be the client or the provider of the booking of the report.
export function giveWarning(
  adminId: string,
  userId: string,
  input: WarningInput,
  now: Date = new Date(),
): Promise<GiveWarningResult> {
  return prisma.$transaction((tx) => applyWarning(tx, adminId, userId, input, now));
}

// The warning and its steps, with the transaction of the caller: the decision on a report (lib/admin/
// decision.ts) warns in the same transaction that closes the report, so both succeed or fail together.
export async function applyWarning(
  tx: Prisma.TransactionClient,
  adminId: string,
  userId: string,
  input: WarningInput,
  now: Date = new Date(),
): Promise<GiveWarningResult> {
  const user = await tx.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      role: true,
      deletedAt: true,
      suspendedUntil: true,
      suspendedIndefinitely: true,
      confirmEachBooking: true,
      providerProfile: { select: { id: true, rankingPenaltyUntil: true } },
    },
  });
  if (user === null || user.deletedAt !== null || user.role === 'ADMIN') {
    return { kind: 'user_not_found' };
  }
  const report = await tx.report.findUnique({
    where: { id: input.reportId },
    select: { booking: { select: { clientId: true, provider: { select: { userId: true } } } } },
  });
  if (report === null) return { kind: 'report_not_found' };
  if (report.booking.clientId !== userId && report.booking.provider.userId !== userId) {
    return { kind: 'not_a_party' };
  }

  const warning = await tx.userWarning.create({
    data: {
      userId,
      reportId: input.reportId,
      adminId,
      reason: input.reason,
      severity: input.severity,
      note: input.note ?? null,
    },
    select: warningSelect,
  });
  const [inWindow, noShows] = await Promise.all([
    tx.userWarning.count({ where: { userId, createdAt: { gte: windowStart(now) } } }),
    tx.userWarning.count({ where: { userId, reason: 'NO_SHOW' } }),
  ]);
  const steps = warningSteps({
    role: user.role,
    severity: input.severity,
    inWindow,
    noShows,
    now,
  });

  const suspendedUntil = later(user.suspendedUntil, steps.suspendedUntil);
  const suspendedIndefinitely = user.suspendedIndefinitely || steps.suspendedIndefinitely;
  const newSuspension = steps.suspendedIndefinitely || steps.suspendedUntil !== null;
  const rankingPenaltyUntil = later(
    user.providerProfile?.rankingPenaltyUntil ?? null,
    steps.rankingPenaltyUntil,
  );
  const confirmEachBooking = user.confirmEachBooking || steps.confirmEachBooking;

  const userData: Prisma.UserUpdateInput = {};
  if (newSuspension) {
    userData.suspendedUntil = suspendedUntil;
    userData.suspendedIndefinitely = suspendedIndefinitely;
  }
  if (steps.confirmEachBooking && !user.confirmEachBooking) userData.confirmEachBooking = true;
  if (Object.keys(userData).length > 0)
    await tx.user.update({ where: { id: userId }, data: userData });
  if (user.providerProfile !== null && steps.rankingPenaltyUntil !== null) {
    await tx.providerProfile.update({
      where: { id: user.providerProfile.id },
      data: { rankingPenaltyUntil },
    });
  }

  const parts = [`${input.severity} warning (${input.reason}), ${inWindow} in the last 3 months`];
  if (steps.rankingPenaltyUntil !== null) parts.push('ranking penalty');
  if (steps.confirmEachBooking && !user.confirmEachBooking) parts.push('must confirm each booking');
  await logAdminAction(tx, {
    adminId,
    action: 'USER_WARNED',
    targetType: 'USER',
    targetId: userId,
    note: [parts.join(', '), input.note].filter(Boolean).join(': '),
  });
  if (newSuspension) {
    await logAdminAction(tx, {
      adminId,
      action: 'USER_SUSPENDED',
      targetType: 'USER',
      targetId: userId,
      note: suspendedIndefinitely
        ? 'Automatic: serious warning, suspended until an admin lifts it'
        : `Automatic: ${inWindow} warnings in 3 months, suspended until ${suspendedUntil?.toISOString()}`,
    });
  }

  return {
    kind: 'ok',
    warning,
    effects: {
      warningsInLast3Months: inWindow,
      suspendedUntil: isSuspended({ suspendedUntil, suspendedIndefinitely }, now)
        ? suspendedUntil
        : null,
      suspendedIndefinitely,
      rankingPenaltyUntil,
      confirmEachBooking,
    },
  };
}

export type UserWarnings = {
  warnings: WarningItem[];
  summary: Effects & { total: number };
};

const MAX_LISTED = 100;

// The warnings of a user, newest first (at most 100), with where the user stands now. null when the
// user does not exist.
export async function listUserWarnings(
  userId: string,
  now: Date = new Date(),
): Promise<UserWarnings | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      suspendedUntil: true,
      suspendedIndefinitely: true,
      confirmEachBooking: true,
      providerProfile: { select: { rankingPenaltyUntil: true } },
    },
  });
  if (user === null) return null;
  const [warnings, total, inWindow] = await Promise.all([
    prisma.userWarning.findMany({
      where: { userId },
      select: warningSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: MAX_LISTED,
    }),
    prisma.userWarning.count({ where: { userId } }),
    prisma.userWarning.count({ where: { userId, createdAt: { gte: windowStart(now) } } }),
  ]);
  const penalty = user.providerProfile?.rankingPenaltyUntil ?? null;
  return {
    warnings,
    summary: {
      total,
      warningsInLast3Months: inWindow,
      suspendedUntil: isSuspended(user, now) ? user.suspendedUntil : null,
      suspendedIndefinitely: user.suspendedIndefinitely,
      rankingPenaltyUntil: penalty !== null && penalty > now ? penalty : null,
      confirmEachBooking: user.confirmEachBooking,
    },
  };
}

export type LiftResult = { kind: 'ok' } | { kind: 'not_found' } | { kind: 'not_suspended' };

// An admin lifts a suspension (a serious warning, or the 7 days not over yet). Written in the log.
export async function liftSuspension(
  adminId: string,
  userId: string,
  note: string | undefined,
  now: Date = new Date(),
): Promise<LiftResult> {
  return prisma.$transaction(async (tx): Promise<LiftResult> => {
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { suspendedUntil: true, suspendedIndefinitely: true },
    });
    if (user === null) return { kind: 'not_found' };
    if (!isSuspended(user, now)) return { kind: 'not_suspended' };
    await tx.user.update({
      where: { id: userId },
      data: { suspendedUntil: null, suspendedIndefinitely: false },
    });
    await logAdminAction(tx, {
      adminId,
      action: 'USER_SUSPENSION_LIFTED',
      targetType: 'USER',
      targetId: userId,
      note,
    });
    return { kind: 'ok' };
  });
}
