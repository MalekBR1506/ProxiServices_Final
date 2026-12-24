import type { Role, WarningSeverity } from '@/app/generated/prisma/client';

// The steps that follow a warning (docs/admin.md, "Dispute resolution guide"). Pure: the database
// part is in warnings.ts. The warnings are counted over the last 3 months.

export const WARNING_WINDOW_MONTHS = 3;
export const SUSPENSION_DAYS = 7;
// A client with this many no-show warnings must confirm each new booking.
export const NO_SHOW_LIMIT = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

// The start of the window: 3 months before `now`.
export function windowStart(now: Date): Date {
  const start = new Date(now);
  start.setUTCMonth(start.getUTCMonth() - WARNING_WINDOW_MONTHS);
  return start;
}

// The end of a penalty that lasts the length of the window.
export function windowEnd(now: Date): Date {
  const end = new Date(now);
  end.setUTCMonth(end.getUTCMonth() + WARNING_WINDOW_MONTHS);
  return end;
}

export type Steps = {
  // Until an admin lifts it (a serious warning).
  suspendedIndefinitely: boolean;
  // Set by the 3rd warning in 3 months; null when there is no such step.
  suspendedUntil: Date | null;
  // Set for a provider by the 2nd warning in 3 months (and the following ones).
  rankingPenaltyUntil: Date | null;
  // Set for a client by the 3rd no-show.
  confirmEachBooking: boolean;
};

// `inWindow` counts the warnings of the last 3 months including the new one, `noShows` the no-show
// warnings of a client (all time) including the new one.
export function warningSteps(input: {
  role: Role;
  severity: WarningSeverity;
  inWindow: number;
  noShows: number;
  now: Date;
}): Steps {
  const { role, severity, inWindow, noShows, now } = input;
  return {
    suspendedIndefinitely: severity === 'SERIOUS',
    suspendedUntil: inWindow >= 3 ? new Date(now.getTime() + SUSPENSION_DAYS * DAY_MS) : null,
    rankingPenaltyUntil: role === 'PROVIDER' && inWindow >= 2 ? windowEnd(now) : null,
    confirmEachBooking: role === 'CLIENT' && noShows >= NO_SHOW_LIMIT,
  };
}

// A suspension is in force when it is indefinite or its end is in the future.
export function isSuspended(
  user: { suspendedUntil: Date | null; suspendedIndefinitely: boolean },
  now: Date = new Date(),
): boolean {
  return user.suspendedIndefinitely || (user.suspendedUntil !== null && user.suspendedUntil > now);
}

// The later of two optional dates: a step never shortens a penalty that is already longer.
export function later(a: Date | null, b: Date | null): Date | null {
  if (a === null) return b;
  if (b === null) return a;
  return a > b ? a : b;
}
