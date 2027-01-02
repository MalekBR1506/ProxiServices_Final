import {
  availableProviderIds,
  getFreeSlots,
  nextDate,
  SLOT_MINUTES,
  tunisDay,
} from '@/lib/booking/slots';

import type { When } from './when';

// Who is free when the client says "Tawa", "Lyoum" or "Ghodwa". It uses the availability helpers of
// lib/booking/slots.ts (weekly hours, time off, bookings), never a rule of its own.

const MS_PER_MINUTE = 60_000;

// How many days ahead the nearest free time is searched, and for how many providers (the best ones).
export const LOOK_AHEAD_DAYS = 7;
export const LOOK_AHEAD_PROVIDERS = 5;

// The next slot start from `now` (the grid is the one of the booking form).
export function nextSlotStart(now: Date): Date {
  const step = SLOT_MINUTES * MS_PER_MINUTE;
  return new Date(Math.ceil(now.getTime() / step) * step);
}

// The first free start of each provider that is free for `when`. `flexible` filters nothing.
export async function freeStarts(
  providerIds: readonly string[],
  when: Exclude<When, 'flexible'>,
  now: Date,
): Promise<Map<string, Date>> {
  const result = new Map<string, Date>();
  if (when === 'now') {
    const start = nextSlotStart(now);
    const end = new Date(start.getTime() + SLOT_MINUTES * MS_PER_MINUTE);
    for (const id of await availableProviderIds(providerIds, start, end, now)) {
      result.set(id, start);
    }
    return result;
  }
  const today = tunisDay(now);
  const date = when === 'today' ? today : nextDate(today);
  const rows = await Promise.all(
    providerIds.map(async (id) => ({ id, slots: await getFreeSlots(id, date, now) })),
  );
  for (const { id, slots } of rows) {
    if (slots.length > 0) result.set(id, slots[0].start);
  }
  return result;
}

// The nearest free time of the best providers in the next days, or null when there is none.
export async function nextFreeTime(
  providerIds: readonly string[],
  now: Date,
): Promise<Date | null> {
  const ids = providerIds.slice(0, LOOK_AHEAD_PROVIDERS);
  let day = tunisDay(now);
  for (let i = 0; i < LOOK_AHEAD_DAYS; i += 1) {
    const rows = await Promise.all(ids.map((id) => getFreeSlots(id, day, now)));
    const starts = rows.flatMap((slots) => (slots.length > 0 ? [slots[0].start] : []));
    if (starts.length > 0) {
      return new Date(Math.min(...starts.map((start) => start.getTime())));
    }
    day = nextDate(day);
  }
  return null;
}
