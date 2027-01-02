// The weeks of the admin charts. No database here: only dates.
//
// The weeks of the app start on Monday, at midnight in Tunis (Africa/Tunis), not in UTC: a booking
// made on Sunday at 23:59 in Tunis belongs to the old week, even if it is already Monday in some
// other country. The time zone is read from the system (Intl), so nothing here assumes "+1".
const TIME_ZONE = 'Africa/Tunis';
const DAY_MS = 24 * 60 * 60 * 1000;
export const WEEKS_SHOWN = 8;

const formatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: 'numeric',
  second: 'numeric',
});

// The date and the time on the wall of Tunis at this instant.
export function tunisParts(date: Date) {
  const parts = Object.fromEntries(formatter.formatToParts(date).map((p) => [p.type, p.value]));
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

// How far the wall clock of Tunis is ahead of UTC at this instant, in milliseconds.
function offsetMs(date: Date): number {
  const t = tunisParts(date);
  const wallAsUtc = Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  return wallAsUtc - Math.floor(date.getTime() / 1000) * 1000;
}

// The instant (UTC) of midnight in Tunis on a calendar date. Done twice so that a change of offset
// on that very day (summer time, which Tunisia does not use today) would still give the right instant.
export function tunisMidnight(year: number, month: number, day: number): Date {
  const wall = Date.UTC(year, month - 1, day);
  const first = wall - offsetMs(new Date(wall));
  return new Date(wall - offsetMs(new Date(first)));
}

export type WeekBucket = {
  // The Monday of the week, in Tunis: 'YYYY-MM-DD'.
  weekStart: string;
  // Monday 00:00 in Tunis, included.
  start: Date;
  // The next Monday 00:00 in Tunis, not included.
  end: Date;
};

// The last `count` weeks, oldest first. The last one is the week that contains `now`.
export function lastWeeks(now: Date, count: number): WeekBucket[] {
  const today = tunisParts(now);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  const sinceMonday = (new Date(todayUtc).getUTCDay() + 6) % 7; // Monday = 0 ... Sunday = 6
  const thisMonday = todayUtc - sinceMonday * DAY_MS;

  return Array.from({ length: count }, (_unused, index) => {
    const monday = new Date(thisMonday - (count - 1 - index) * 7 * DAY_MS);
    const nextMonday = new Date(monday.getTime() + 7 * DAY_MS);
    return {
      weekStart: monday.toISOString().slice(0, 10),
      start: tunisMidnight(monday.getUTCFullYear(), monday.getUTCMonth() + 1, monday.getUTCDate()),
      end: tunisMidnight(
        nextMonday.getUTCFullYear(),
        nextMonday.getUTCMonth() + 1,
        nextMonday.getUTCDate(),
      ),
    };
  });
}
