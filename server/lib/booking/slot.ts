// A booking can only be made on this grid (docs/bookings.md, rule 11):
// from 07:00 to 20:00, both included, every 30 minutes, from today to 28 days ahead, at least 2 hours
// from now. All in Tunisia time (Africa/Tunis), which is UTC+1 all year: there is no summer time.
// The free slots of the calendar (slots.ts) use the same 30-minute step.

const TUNIS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const BOOKING_DAYS_AHEAD = 28;
export const FIRST_SLOT_MINUTES = 7 * 60;
export const LAST_SLOT_MINUTES = 20 * 60;
export const SLOT_STEP_MINUTES = 30;
// The provider needs time to see the request and to get there.
export const MIN_NOTICE_MS = 2 * 60 * 60 * 1000;

// An urgent request ("C'est urgent") has no slot: it is sent for now, and only while the day is open,
// from 07:00 (included) to 20:00 (excluded) in Tunisia time, until the provider's own hours exist (R14).
export function isUrgentOpen(now: Date): boolean {
  const local = new Date(now.getTime() + TUNIS_OFFSET_MS);
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  return minutes >= FIRST_SLOT_MINUTES && minutes < LAST_SLOT_MINUTES;
}

export type SlotRefusal = 'out-of-range' | 'invalid-slot';

const tunisDay = (date: Date): number => Math.floor((date.getTime() + TUNIS_OFFSET_MS) / DAY_MS);

// Why `scheduledAt` can not be booked at `now`, or null when it can. The day is checked first.
export function checkSlot(scheduledAt: Date, now: Date): SlotRefusal | null {
  const ahead = tunisDay(scheduledAt) - tunisDay(now);
  if (ahead < 0 || ahead > BOOKING_DAYS_AHEAD) return 'out-of-range';

  const local = new Date(scheduledAt.getTime() + TUNIS_OFFSET_MS);
  const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
  const exact = local.getUTCSeconds() === 0 && local.getUTCMilliseconds() === 0;
  const onGrid = exact && minutes % SLOT_STEP_MINUTES === 0;
  if (!onGrid || minutes < FIRST_SLOT_MINUTES || minutes > LAST_SLOT_MINUTES) return 'invalid-slot';

  return scheduledAt.getTime() - now.getTime() >= MIN_NOTICE_MS ? null : 'invalid-slot';
}
