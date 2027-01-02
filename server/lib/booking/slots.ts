import { prisma } from '@/lib/prisma';

import { BLOCKING_STATUSES } from './create';
import { expireRequests } from './expire';
import { SLOT_STEP_MINUTES } from './slot';

// Free time slots of a provider (docs/api-contract.md, "Free slots of a provider"). The weekly hours
// of a provider (`WeeklyAvailability`) are minutes since midnight in the time zone of Tunis, not in UTC:
// 9:00 is 540 whatever the offset of the server. The zone is read through Intl, never as a fixed
// "+01:00". The API itself speaks UTC (ISO 8601 strings).
//
// A booking has no duration (docs/bookings.md), so a booking takes the slot that contains its
// `scheduledAt`. The `weekday` of the weekly hours follows `Date.getDay()`: 0 is Sunday, 1 is Monday.

export const TIME_ZONE = 'Africa/Tunis';
// 30 minutes: the same grid as the booking form and POST /api/bookings (lib/booking/slot.ts, #100).
export const SLOT_MINUTES = SLOT_STEP_MINUTES;

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_DAY = 1440;

export type Slot = { start: Date; end: Date };
export type SlotStatus = 'free' | 'busy';
export type SlotWithStatus = Slot & { status: SlotStatus };
export type Hours = { startMinute: number; endMinute: number };
export type TimeOffPeriod = { from: Date; to: Date };

// ---- Time zone (pure) ----------------------------------------------------------------------------

const partsFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

// The wall clock of Tunis at `instant`, as numbers.
function tunisParts(instant: Date) {
  const values: Record<string, number> = {};
  for (const part of partsFormat.formatToParts(instant)) {
    if (part.type !== 'literal') values[part.type] = Number(part.value);
  }
  return {
    year: values.year,
    month: values.month,
    day: values.day,
    minuteOfDay: values.hour * 60 + values.minute,
    second: values.second,
  };
}

// How far the wall clock of Tunis is ahead of UTC at `instant`, in milliseconds.
function offsetMs(instant: Date): number {
  const p = tunisParts(instant);
  const wall = Date.UTC(p.year, p.month - 1, p.day, 0, p.minuteOfDay, p.second);
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

// The instant (UTC) at which the wall clock of Tunis shows `minutes` after midnight on `date`
// (YYYY-MM-DD). `minutes` may be 1440 or more: it is then the next day.
export function tunisToInstant(date: string, minutes: number): Date {
  const [year, month, day] = date.split('-').map(Number);
  const wall = Date.UTC(year, month - 1, day, 0, minutes);
  // The offset depends on the instant, so it is found in two steps (it never changes between them
  // unless the clock changes within the day).
  let instant = new Date(wall - offsetMs(new Date(wall)));
  instant = new Date(wall - offsetMs(instant));
  return instant;
}

// The calendar day (YYYY-MM-DD) in Tunis of an instant: 23:30 UTC on the 20th is already the 21st.
export function tunisDay(instant: Date): string {
  const p = tunisParts(instant);
  return `${String(p.year).padStart(4, '0')}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

// The weekday (0 = Sunday) of a calendar date.
export function weekdayOf(date: string): number {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

// The date after `date`, as YYYY-MM-DD.
export function nextDate(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

// ---- Slots (pure) --------------------------------------------------------------------------------

// The 30-minute slots of one day: from the start of each interval of the weekly hours, one slot every
// 30 minutes. A last part shorter than 30 minutes is dropped. Sorted by start, without twice the same
// start.
export function buildSlots(date: string, hours: readonly Hours[]): Slot[] {
  const starts = new Set<number>();
  for (const { startMinute, endMinute } of hours) {
    for (let minute = startMinute; minute + SLOT_MINUTES <= endMinute; minute += SLOT_MINUTES) {
      starts.add(minute);
    }
  }
  return [...starts]
    .sort((a, b) => a - b)
    .map((minute) => ({
      start: tunisToInstant(date, minute),
      end: tunisToInstant(date, minute + SLOT_MINUTES),
    }));
}

export type FreeSlotsInput = {
  date: string;
  hours: readonly Hours[];
  timeOffs: readonly TimeOffPeriod[];
  /** The `scheduledAt` of the bookings that block a slot (PENDING, ACCEPTED, IN_PROGRESS). */
  bookedAt: readonly Date[];
  now: Date;
};

// Every slot of the day with its status: "free", or "busy" when it can not be booked: it has started
// already, a time off overlaps it, or a booking has its time inside it.
export function daySlots({
  date,
  hours,
  timeOffs,
  bookedAt,
  now,
}: FreeSlotsInput): SlotWithStatus[] {
  return buildSlots(date, hours).map((slot) => {
    const busy =
      slot.start.getTime() < now.getTime() ||
      timeOffs.some((off) => off.from < slot.end && slot.start < off.to) ||
      bookedAt.some((at) => at >= slot.start && at < slot.end);
    return { ...slot, status: busy ? 'busy' : 'free' };
  });
}

// The slots of the day that are free: not started yet, not overlapping a time off, and with no booking
// at a time inside them.
export function freeSlots(input: FreeSlotsInput): Slot[] {
  return daySlots(input)
    .filter((slot) => slot.status === 'free')
    .map(({ start, end }) => ({ start, end }));
}

// ---- Data ----------------------------------------------------------------------------------------

// All the slots of a provider (`ProviderProfile.id`) on `date` (YYYY-MM-DD, the day in Tunis), each free
// or busy. Read only. A provider without weekly hours on that weekday has no slot. `now` is for the tests.
export async function getDaySlots(
  providerId: string,
  date: string,
  now: Date = new Date(),
): Promise<SlotWithStatus[]> {
  const dayStart = tunisToInstant(date, 0);
  const dayEnd = tunisToInstant(date, MINUTES_PER_DAY);

  // First, so that a due request that nobody has read yet does not hold its slot (same as takenSlots).
  await expireRequests({ providerId, scheduledAt: { gte: dayStart, lt: dayEnd } }, now);

  const [hours, timeOffs, bookings] = await Promise.all([
    prisma.weeklyAvailability.findMany({
      where: { providerId, weekday: weekdayOf(date) },
      select: { startMinute: true, endMinute: true },
    }),
    prisma.timeOff.findMany({
      where: { providerId, from: { lt: dayEnd }, to: { gt: dayStart } },
      select: { from: true, to: true },
    }),
    prisma.booking.findMany({
      where: {
        providerId,
        status: { in: [...BLOCKING_STATUSES] },
        scheduledAt: { gte: dayStart, lt: dayEnd },
      },
      select: { scheduledAt: true },
    }),
  ]);

  return daySlots({
    date,
    hours,
    timeOffs,
    bookedAt: bookings.map((booking) => booking.scheduledAt),
    now,
  });
}

// The free slots of a provider on `date`: the slots of getDaySlots that are free.
export async function getFreeSlots(
  providerId: string,
  date: string,
  now: Date = new Date(),
): Promise<Slot[]> {
  return (await getDaySlots(providerId, date, now))
    .filter((slot) => slot.status === 'free')
    .map(({ start, end }) => ({ start, end }));
}

// ---- Is a provider available at a given time? (used by the chatbot) -------------------------------

/**
 * Which of `providerIds` are available during the whole period [start, end). Two or three queries for
 * all the providers together, not one per provider. A provider is available when ALL of this is true:
 *  - `start` is not in the past, and `start` is before `end`;
 *  - the period is inside one day of Tunis (it may end exactly at midnight) and ONE interval of the
 *    weekly hours of that weekday covers all of it (hours are in Tunis time);
 *  - no time off overlaps the period;
 *  - no booking in status PENDING, ACCEPTED or IN_PROGRESS has its `scheduledAt` in [start, end).
 * It does not check that the provider is listed or approved: pass the ids of providers that the search
 * already found. Read only.
 *
 * @param providerIds `ProviderProfile.id` of the providers to test.
 * @param start Start of the period, an instant (a `Date`, UTC).
 * @param end End of the period, excluded, after `start`.
 * @param now The current time; only the tests change it.
 * @returns The ids that are available, in the order of `providerIds`, without duplicates.
 */
export async function availableProviderIds(
  providerIds: readonly string[],
  start: Date,
  end: Date,
  now: Date = new Date(),
): Promise<string[]> {
  const ids = [...new Set(providerIds)];
  if (ids.length === 0) return [];
  if (!(start.getTime() < end.getTime()) || start.getTime() < now.getTime()) return [];

  const first = tunisParts(start);
  const date = `${first.year}-${String(first.month).padStart(2, '0')}-${String(first.day).padStart(2, '0')}`;
  const startMinute = first.minuteOfDay;
  // The end is on the same day of Tunis, or exactly at the next midnight (minute 1440).
  const endMinute = Math.round((end.getTime() - tunisToInstant(date, 0).getTime()) / MS_PER_MINUTE);
  const endsOnTheMinute = tunisToInstant(date, endMinute).getTime() === end.getTime();
  if (!endsOnTheMinute || endMinute > MINUTES_PER_DAY) return [];

  // First, for all the providers at once: a due request that nobody has read yet does not hold the period.
  await expireRequests({ providerId: { in: ids }, scheduledAt: { gte: start, lt: end } }, now);

  const [covering, off, booked] = await Promise.all([
    prisma.weeklyAvailability.findMany({
      where: {
        providerId: { in: ids },
        weekday: weekdayOf(date),
        startMinute: { lte: startMinute },
        endMinute: { gte: endMinute },
      },
      select: { providerId: true },
    }),
    prisma.timeOff.findMany({
      where: { providerId: { in: ids }, from: { lt: end }, to: { gt: start } },
      select: { providerId: true },
    }),
    prisma.booking.findMany({
      where: {
        providerId: { in: ids },
        status: { in: [...BLOCKING_STATUSES] },
        scheduledAt: { gte: start, lt: end },
      },
      select: { providerId: true },
    }),
  ]);

  const open = new Set(covering.map((row) => row.providerId));
  for (const row of [...off, ...booked]) open.delete(row.providerId);
  return ids.filter((id) => open.has(id));
}

/**
 * Is ONE provider available during the whole period [start, end)? Same rules as
 * {@link availableProviderIds}.
 *
 * @param providerId `ProviderProfile.id` of the provider.
 * @param start Start of the period (a `Date`, UTC).
 * @param end End of the period, excluded, after `start`.
 */
export async function isProviderAvailable(
  providerId: string,
  start: Date,
  end: Date,
): Promise<boolean> {
  return (await availableProviderIds([providerId], start, end)).length === 1;
}
