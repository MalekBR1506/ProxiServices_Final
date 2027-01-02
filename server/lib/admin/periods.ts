import type { StatsPeriod } from '@/lib/validation/admin';

import { tunisMidnight, tunisParts } from './weeks';

// The time windows of the admin statistics (GET /api/admin/stats?period=...). No database here.
//
// Every day starts at midnight in Tunis (Africa/Tunis), and a week starts on Monday, like the weeks of
// ./weeks.ts. A period always ends at the end of today (in Tunis) and is cut in buckets for the chart:
//   7d   the last 7 days, today included: 7 buckets of one day;
//   30d  the last 30 days, today included: one bucket per week (Monday), the first one cut at the
//        start of the period, so 5 or 6 buckets (30 bars would not fit on a phone);
//   12m  this month and the 11 before (from the 1st): 12 buckets of one month.
// The buckets touch each other and cover exactly the period, so their counts add up to its total.

const DAY_MS = 24 * 60 * 60 * 1000;

export type PeriodUnit = 'day' | 'week' | 'month';

export type PeriodBucket = {
  // The first day of the bucket in Tunis, 'YYYY-MM-DD': the day, the Monday of the week, or the 1st of
  // the month. For the first week of 30d it is still the Monday, even if the period starts later.
  label: string;
  // Included.
  start: Date;
  // Not included.
  end: Date;
};

export type StatsWindow = {
  period: StatsPeriod;
  unit: PeriodUnit;
  // The first and the last day of the period in Tunis, both included, 'YYYY-MM-DD'.
  from: string;
  to: string;
  start: Date;
  end: Date;
  buckets: PeriodBucket[];
};

// A calendar day as the UTC midnight of that date: only used to count days, never as an instant.
type CalendarDay = number;

const isoDay = (day: CalendarDay) => new Date(day).toISOString().slice(0, 10);

function midnightOf(day: CalendarDay): Date {
  const date = new Date(day);
  return tunisMidnight(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate());
}

function addMonths(day: CalendarDay, months: number): CalendarDay {
  const date = new Date(day);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1);
}

function mondayOf(day: CalendarDay): CalendarDay {
  return day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS;
}

export function statsWindow(period: StatsPeriod, now: Date): StatsWindow {
  const parts = tunisParts(now);
  const today: CalendarDay = Date.UTC(parts.year, parts.month - 1, parts.day);
  const tomorrow = today + DAY_MS;

  let first: CalendarDay;
  let unit: PeriodUnit;
  // The first day of each bucket, oldest first.
  let starts: CalendarDay[];
  if (period === '12m') {
    unit = 'month';
    first = addMonths(today, -11);
    starts = Array.from({ length: 12 }, (_unused, index) => addMonths(first, index));
  } else if (period === '30d') {
    unit = 'week';
    first = today - 29 * DAY_MS;
    starts = [];
    for (let monday = mondayOf(first); monday <= today; monday += 7 * DAY_MS) starts.push(monday);
  } else {
    unit = 'day';
    first = today - 6 * DAY_MS;
    starts = Array.from({ length: 7 }, (_unused, index) => first + index * DAY_MS);
  }

  const start = midnightOf(first);
  const end = midnightOf(tomorrow);
  const buckets = starts.map((day, index) => {
    const next = index + 1 < starts.length ? starts[index + 1] : tomorrow;
    return {
      label: isoDay(day),
      // The first week of 30d can start before the period: it is cut.
      start: day < first ? start : midnightOf(day),
      end: midnightOf(next),
    };
  });

  return { period, unit, from: isoDay(first), to: isoDay(today), start, end, buckets };
}
