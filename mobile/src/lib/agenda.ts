import { appT, type Translate } from '@/i18n/live';
import {
  addDays,
  formatMinutes,
  tunisDate,
  tunisParts,
  tunisToInstant,
  type TimeOff,
} from '@/lib/schedule';

// The month agenda of a provider, without React (tested in __tests__/agenda.test.ts). A month is the
// text "YYYY-MM"; a day is "YYYY-MM-DD". Every day and every hour is read in the time of TUNIS (see
// lib/schedule.ts), never in the zone of the phone.

// "2026-12" -> "Décembre 2026" ("December 2026", "ديسمبر 2026"). The month names are in the dictionaries
// (provider.dates.months); a component passes the `t` of useTranslation().
export function monthLabel(month: string, t: Translate = appT): string {
  const [year, number] = month.split('-').map(Number);
  const name = number >= 1 && number <= 12 ? t(`provider.dates.months.${number}`) : '';
  return `${name} ${year}`;
}

// The month of today in Tunis.
export function currentMonth(now: Date): string {
  return tunisDate(now).slice(0, 7);
}

// The month `delta` months later (negative: earlier). December + 1 is January of the next year.
export function shiftMonth(month: string, delta: number): string {
  const [year, number] = month.split('-').map(Number);
  const moved = new Date(Date.UTC(year, number - 1 + delta, 1));
  return moved.toISOString().slice(0, 7);
}

// The chevron of the previous / next month button. In right-to-left the row is mirrored (the previous
// month is on the right), so the arrows are mirrored too: each one points to the outside of the row.
export function monthArrowIcon(
  direction: 'previous' | 'next',
  rtl: boolean,
): 'chevron-left' | 'chevron-right' {
  const pointsLeft = direction === 'previous' ? !rtl : rtl;
  return pointsLeft ? 'chevron-left' : 'chevron-right';
}

export function daysInMonth(month: string): number {
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

// The cells of the grid, Monday first: `null` for the empty cells before the 1st and after the last
// day, so that every row has 7 cells.
export function monthCells(month: string): (string | null)[] {
  const [year, number] = month.split('-').map(Number);
  const sundayFirst = new Date(Date.UTC(year, number - 1, 1)).getUTCDay();
  const before = (sundayFirst + 6) % 7;
  const days = Array.from(
    { length: daysInMonth(month) },
    (_, index) => `${month}-${String(index + 1).padStart(2, '0')}`,
  );
  const cells: (string | null)[] = [...Array<null>(before).fill(null), ...days];
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

// The colour step of a day by its number of bookings: 0 plain, 1-2 light, 3-4 medium, 5 and more strong.
export type DayLevel = 0 | 1 | 2 | 3;
export function dayLevel(count: number): DayLevel {
  if (count >= 5) return 3;
  if (count >= 3) return 2;
  if (count >= 1) return 1;
  return 0;
}

// Whether a time off overlaps a day of Tunis: it starts before the end of the day and ends after its
// start (a time off that ends exactly at midnight does not cover the next day).
export function isDayInTimeOff(
  day: string,
  timeOffs: readonly Pick<TimeOff, 'from' | 'to'>[],
): boolean {
  const start = tunisToInstant(day, 0).getTime();
  const end = tunisToInstant(addDays(day, 1), 0).getTime();
  return timeOffs.some(
    (off) => new Date(off.from).getTime() < end && new Date(off.to).getTime() > start,
  );
}

// "2026-12-21T08:00:00.000Z" -> "09:00" (Tunis).
export function hourText(iso: string): string {
  return formatMinutes(tunisParts(new Date(iso)).minuteOfDay);
}

// The day to select when a month opens: today when it is that month, else none.
export function defaultSelectedDay(month: string, now: Date): string | null {
  return currentMonth(now) === month ? tunisDate(now) : null;
}
