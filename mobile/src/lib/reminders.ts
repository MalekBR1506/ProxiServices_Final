import type { BookingStatus } from '@/lib/bookings';

// Reminders before a job (M26): the phone shows a local notification the evening before at 20:00 and one
// hour before the visit, for the bookings that are ACCEPTED (a request that is not accepted yet, a
// finished or a cancelled booking has none). Only pure functions here, no native module: the planning is
// tested in __tests__/reminders.test.ts, and lib/local-notifications.ts gives the plan to the phone.
//
// Times are the local time of the phone (the app is used in Tunisia). A reminder that would be in the past
// is never planned, so a booking made at 21:00 for 09:00 the next day only gets its "1 hour" reminder.
// The plan is rebuilt from the bookings each time the app opens or something new arrives, and compared with
// what the phone already has: a booking that was moved or cancelled loses its old reminders, because the
// identifier of a reminder holds the booking, the kind and the minute of the visit.

export const REMINDER_KINDS = ['evening', 'hour'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

/** The evening reminder: 20:00 the day before the visit. */
export const EVENING_HOUR = 20;
/** The other one: this many minutes before the visit. */
export const HOUR_BEFORE_MINUTES = 60;
/** A reminder must be at least this far in the future (seconds), or the phone would show it at once. */
export const MIN_LEAD_SECONDS = 30;
/** iOS keeps 64 scheduled notifications: plan the soonest ones only. */
export const MAX_REMINDERS = 60;

export const REMINDER_PREFIX = 'reminder|';

export type ReminderBooking = {
  id: string;
  status: BookingStatus;
  /** ISO date, the time of the visit. */
  scheduledAt: string;
  provider?: { name: string } | null;
  client?: { name: string } | null;
};

export type PlannedReminder = {
  /** Stable identifier: `reminder|<booking>|<kind>|<minutes since 1970 of the visit>`. */
  identifier: string;
  kind: ReminderKind;
  at: Date;
  title: string;
  body: string;
  bookingId: string;
};

export type ReminderTexts = (
  key: `reminders.${ReminderKind}.${'title' | 'body' | 'bodyAlone'}`,
  values: { time: string; who: string },
) => string;

export function isRemindable(status: BookingStatus): boolean {
  return status === 'ACCEPTED';
}

export function reminderIdentifier(bookingId: string, kind: ReminderKind, visit: Date): string {
  return `${REMINDER_PREFIX}${bookingId}|${kind}|${Math.floor(visit.getTime() / 60_000)}`;
}

export function isReminderIdentifier(identifier: string): boolean {
  return identifier.startsWith(REMINDER_PREFIX);
}

// When each reminder is due for a visit.
export function reminderDates(visit: Date): Record<ReminderKind, Date> {
  const evening = new Date(visit);
  evening.setDate(evening.getDate() - 1);
  evening.setHours(EVENING_HOUR, 0, 0, 0);
  return { evening, hour: new Date(visit.getTime() - HOUR_BEFORE_MINUTES * 60_000) };
}

// "09:30", in the local time of the phone.
export function visitTime(visit: Date): string {
  const hours = String(visit.getHours()).padStart(2, '0');
  const minutes = String(visit.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function otherParty(booking: ReminderBooking, role: 'CLIENT' | 'PROVIDER'): string {
  const person = role === 'PROVIDER' ? booking.client : booking.provider;
  return person?.name?.trim() ?? '';
}

// The reminders to have on the phone now: the future ones of the accepted bookings, the soonest first.
export function planReminders(input: {
  bookings: readonly ReminderBooking[];
  role: 'CLIENT' | 'PROVIDER';
  now: Date;
  t: ReminderTexts;
}): PlannedReminder[] {
  const { bookings, role, now, t } = input;
  const earliest = now.getTime() + MIN_LEAD_SECONDS * 1000;
  const planned: PlannedReminder[] = [];

  for (const booking of bookings) {
    if (!isRemindable(booking.status)) continue;
    const visit = new Date(booking.scheduledAt);
    if (Number.isNaN(visit.getTime())) continue;
    const dates = reminderDates(visit);
    const values = { time: visitTime(visit), who: otherParty(booking, role) };
    for (const kind of REMINDER_KINDS) {
      const at = dates[kind];
      if (at.getTime() < earliest || at.getTime() >= visit.getTime()) continue;
      planned.push({
        identifier: reminderIdentifier(booking.id, kind, visit),
        kind,
        at,
        title: t(`reminders.${kind}.title`, values),
        // Without a name (an old booking with no name) the text has no "with ...".
        body: t(values.who ? `reminders.${kind}.body` : `reminders.${kind}.bodyAlone`, values),
        bookingId: booking.id,
      });
    }
  }

  return planned.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_REMINDERS);
}

// What to change on the phone: cancel the reminders it has that are not wanted any more (cancelled or
// moved booking, past reminder), schedule the wanted ones it does not have. Notifications that are not
// reminders are never touched.
export function diffReminders(
  planned: readonly PlannedReminder[],
  scheduledIdentifiers: readonly string[],
): { toCancel: string[]; toSchedule: PlannedReminder[] } {
  const wanted = new Set(planned.map((reminder) => reminder.identifier));
  const present = new Set(scheduledIdentifiers);
  return {
    toCancel: scheduledIdentifiers.filter(
      (identifier) => isReminderIdentifier(identifier) && !wanted.has(identifier),
    ),
    toSchedule: planned.filter((reminder) => !present.has(reminder.identifier)),
  };
}
