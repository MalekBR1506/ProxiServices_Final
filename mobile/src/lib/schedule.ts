// The weekly hours and the days off of a provider, without React (tested in __tests__/schedule.test.ts).
// The routes are /api/provider/availability and /api/provider/time-off (docs/api-contract.md).
//
// The hours are minutes since midnight in the time zone of TUNIS (not the zone of the phone, not UTC):
// 9:00 is 540. The weekday follows Date.getDay(): 0 is Sunday. The dates of a time off are ISO 8601
// strings in UTC; a whole day off runs from midnight in Tunis to midnight in Tunis. The zone is read
// through Intl (no fixed "+01:00").

import { appT, type Translate } from '@/i18n/live';

export const TIME_ZONE = 'Africa/Tunis';

const MINUTES_PER_DAY = 1440;
const STEP = 30;
const FIRST_START = 360; // 06:00
const LAST_START = 1410; // 23:30

export const DEFAULT_START = 540; // 09:00
export const DEFAULT_END = 1020; // 17:00

// The week is shown from Monday to Sunday.
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

// The names of the days and months come from the dictionaries (provider.dates in fr/ar/en.json), in
// the language of the app. A component passes the `t` of useTranslation() so that they change with the
// language; the numbers and the hours stay in Latin digits in every language.
export function dayName(weekday: number, t: Translate = appT): string {
  return weekday >= 0 && weekday <= 6 ? t(`provider.dates.weekdays.${weekday}`) : '';
}

// The short name of a day (weekday 0 is Sunday) and of a month (1 is January).
function dayShort(weekday: number, t: Translate): string {
  return t(`provider.dates.weekdaysShort.${weekday}`);
}
export function monthShort(month: number, t: Translate = appT): string {
  return t(`provider.dates.monthsShort.${month}`);
}

// ---------- the hours of the week ----------

export type Interval = Readonly<{ weekday: number; startMinute: number; endMinute: number }>;

// One line of the editor: a weekday, on or off, and its hours (kept while it is off).
export type DayRow = Readonly<{
  weekday: number;
  enabled: boolean;
  startMinute: number;
  endMinute: number;
}>;

// 540 -> "09:00", 1440 -> "24:00".
export function formatMinutes(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return `${String(hours).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

// "09:00" -> 540, "24:00" -> 1440. null for anything else.
export function parseTime(text: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(text);
  if (match === null) return null;
  const minutes = Number(match[1]) * 60 + Number(match[2]);
  return Number(match[2]) < 60 && minutes <= MINUTES_PER_DAY ? minutes : null;
}

// The times of a list: every 30 minutes, from 06:00 to 23:30 for a start and from 06:30 to 24:00 for
// an end. A time that is already set but is not in the list (set by hand in the database, or by an
// older version) is added, so the field never shows nothing.
export function timeOptions(kind: 'start' | 'end', current?: number): number[] {
  const first = kind === 'start' ? FIRST_START : FIRST_START + STEP;
  const last = kind === 'start' ? LAST_START : MINUTES_PER_DAY;
  const times: number[] = [];
  for (let minute = first; minute <= last; minute += STEP) times.push(minute);
  if (current !== undefined && !times.includes(current)) {
    times.push(current);
    times.sort((a, b) => a - b);
  }
  return times;
}

// The 7 rows, Monday first. A weekday with an interval is on; the others are off with 09:00 to 17:00
// ready for when they are switched on. The API writes one interval per weekday; if there were several,
// the first one is kept.
export function rowsFromAvailability(intervals: readonly Interval[]): DayRow[] {
  return WEEK_ORDER.map((weekday) => {
    const found = intervals
      .filter((interval) => interval.weekday === weekday)
      .sort((a, b) => a.startMinute - b.startMinute)[0];
    return found
      ? { weekday, enabled: true, startMinute: found.startMinute, endMinute: found.endMinute }
      : { weekday, enabled: false, startMinute: DEFAULT_START, endMinute: DEFAULT_END };
  });
}

export type AvailabilityBody = Readonly<{ availability: Interval[] }>;

// The body of PUT /api/provider/availability: the whole week, the days that are on, by weekday.
export function availabilityBody(rows: readonly DayRow[]): AvailabilityBody {
  return {
    availability: rows
      .filter((row) => row.enabled)
      .map(({ weekday, startMinute, endMinute }) => ({ weekday, startMinute, endMinute }))
      .sort((a, b) => a.weekday - b.weekday),
  };
}

// The days that are on and whose end is not after their start (the API refuses them with a 400).
export function invalidWeekdays(rows: readonly DayRow[]): number[] {
  return rows
    .filter((row) => row.enabled && row.endMinute <= row.startMinute)
    .map((r) => r.weekday);
}

// Whether the rows are not what the server has.
export function isDirty(rows: readonly DayRow[], saved: readonly Interval[]): boolean {
  return (
    JSON.stringify(availabilityBody(rows)) !==
    JSON.stringify(availabilityBody(rowsFromAvailability(saved)))
  );
}

// ---------- time in Tunis ----------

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

// The wall clock of Tunis at `instant`.
export function tunisParts(instant: Date) {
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

function offsetMs(instant: Date): number {
  const p = tunisParts(instant);
  const wall = Date.UTC(p.year, p.month - 1, p.day, 0, p.minuteOfDay, p.second);
  return wall - Math.floor(instant.getTime() / 1000) * 1000;
}

// The instant at which the clock of Tunis shows `minutes` after midnight on `date` (YYYY-MM-DD).
export function tunisToInstant(date: string, minutes: number): Date {
  const [year, month, day] = date.split('-').map(Number);
  const wall = Date.UTC(year, month - 1, day, 0, minutes);
  let instant = new Date(wall - offsetMs(new Date(wall)));
  instant = new Date(wall - offsetMs(instant));
  return instant;
}

function dateText(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

// The calendar date (YYYY-MM-DD) in Tunis at `instant`.
export function tunisDate(instant: Date): string {
  const p = tunisParts(instant);
  return dateText(p.year, p.month, p.day);
}

// A date moved by `days` (a plain calendar move: it has no hour).
export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// `count` days in a row from `from` (included).
export function daysFrom(from: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(from, index));
}

// "2026-12-21" -> "lun. 21 déc. 2026" ("Mon 21 Dec 2026", "الإثنين 21 ديسمبر 2026").
export function dayLabel(date: string, t: Translate = appT): string {
  const [year, month, day] = date.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${dayShort(weekday, t)} ${day} ${monthShort(month, t)} ${year}`;
}

// ---------- the days off ----------

export type TimeOff = Readonly<{ id: string; from: string; to: string; reason: string | null }>;

// A whole-day time off: from midnight in Tunis on the first day to midnight in Tunis on the day after
// the last day. `lastDay` can be the same day as `firstDay`.
export function wholeDaysRange(firstDay: string, lastDay: string): { from: string; to: string } {
  return {
    from: tunisToInstant(firstDay, 0).toISOString(),
    to: tunisToInstant(addDays(lastDay, 1), 0).toISOString(),
  };
}

// How a time off reads in the list, in the time of Tunis: "lun. 21 déc. 2026" for one whole day,
// "lun. 21 déc. 2026 → mer. 23 déc. 2026" for several, and with the hours when it does not start and end
// at midnight ("lun. 21 déc. 2026 09:00 → lun. 21 déc. 2026 12:00").
export function describeTimeOff(from: string, to: string, t: Translate = appT): string {
  const start = tunisParts(new Date(from));
  const end = tunisParts(new Date(to));
  const startDate = dateText(start.year, start.month, start.day);
  const endDate = dateText(end.year, end.month, end.day);
  const wholeDays =
    start.minuteOfDay === 0 && start.second === 0 && end.minuteOfDay === 0 && end.second === 0;

  if (wholeDays) {
    const lastDay = addDays(endDate, -1);
    return lastDay <= startDate
      ? dayLabel(startDate, t)
      : t('provider.dates.range', { from: dayLabel(startDate, t), to: dayLabel(lastDay, t) });
  }
  return t('provider.dates.range', {
    from: `${dayLabel(startDate, t)} ${formatMinutes(start.minuteOfDay)}`,
    to: `${dayLabel(endDate, t)} ${formatMinutes(end.minuteOfDay)}`,
  });
}
