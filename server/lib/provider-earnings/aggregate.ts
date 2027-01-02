// The earnings of a provider (docs/api-contract.md, "Provider earnings"): pure functions over the
// completed jobs, so the periods and the sums are tested without a database. Every day, week and month
// is the one of Tunisia (UTC+1 all year, no daylight saving time).

const TUNIS_OFFSET_MS = 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export const PERIODS = ['day', 'week', 'month', 'all'] as const;
export type Period = (typeof PERIODS)[number];

export type CompletedJob = {
  completedAt: Date;
  // null for a job completed before the price was asked.
  finalPriceMillimes: number | null;
};

// A moment moved to "Tunisia wall clock as UTC", so the UTC getters read the Tunisian date and time.
const tunis = (date: Date) => new Date(date.getTime() + TUNIS_OFFSET_MS);
const fromTunis = (wall: Date) => new Date(wall.getTime() - TUNIS_OFFSET_MS);

// 00:00 of the Tunisian day of `now`.
export function startOfDay(now: Date): Date {
  const wall = tunis(now);
  return fromTunis(
    new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth(), wall.getUTCDate())),
  );
}

// 00:00 on the Monday of the Tunisian week of `now`.
export function startOfWeek(now: Date): Date {
  const day = startOfDay(now);
  const sinceMonday = (tunis(now).getUTCDay() + 6) % 7;
  return new Date(day.getTime() - sinceMonday * DAY_MS);
}

// 00:00 on the 1st of the Tunisian month of `now`, or of the month `monthsBack` months earlier.
export function startOfMonth(now: Date, monthsBack = 0): Date {
  const wall = tunis(now);
  return fromTunis(new Date(Date.UTC(wall.getUTCFullYear(), wall.getUTCMonth() - monthsBack, 1)));
}

// The start of a period, or null for "all".
export function periodStart(period: Period, now: Date): Date | null {
  switch (period) {
    case 'day':
      return startOfDay(now);
    case 'week':
      return startOfWeek(now);
    case 'month':
      return startOfMonth(now);
    case 'all':
      return null;
  }
}

export type Totals = {
  // Jobs completed in the period.
  jobs: number;
  // Of them, the ones with a final price (the older ones have none).
  pricedJobs: number;
  totalMillimes: number;
  // totalMillimes over pricedJobs, rounded to a millime; null when no job has a price.
  averageMillimes: number | null;
};

export function totalsOf(jobs: readonly CompletedJob[]): Totals {
  let total = 0;
  let priced = 0;
  for (const job of jobs) {
    if (job.finalPriceMillimes === null) continue;
    total += job.finalPriceMillimes;
    priced += 1;
  }
  return {
    jobs: jobs.length,
    pricedJobs: priced,
    totalMillimes: total,
    averageMillimes: priced === 0 ? null : Math.round(total / priced),
  };
}

// The jobs completed from `start` (included) to `end` (excluded); no `start` means from the beginning.
export function inRange(
  jobs: readonly CompletedJob[],
  start: Date | null,
  end: Date,
): CompletedJob[] {
  return jobs.filter(
    (job) =>
      (start === null || job.completedAt.getTime() >= start.getTime()) &&
      job.completedAt.getTime() < end.getTime(),
  );
}

export const MONTHS_SHOWN = 6;

export type MonthTotals = { month: string } & Totals;

// The last 6 Tunisian months, oldest first, the current one last, with a zero for a month with no job.
// `month` is "YYYY-MM".
export function lastMonths(jobs: readonly CompletedJob[], now: Date): MonthTotals[] {
  const months: MonthTotals[] = [];
  for (let back = MONTHS_SHOWN - 1; back >= 0; back -= 1) {
    const start = startOfMonth(now, back);
    const end = back === 0 ? new Date(now.getTime() + 1) : startOfMonth(now, back - 1);
    const wall = tunis(start);
    const month = `${wall.getUTCFullYear()}-${String(wall.getUTCMonth() + 1).padStart(2, '0')}`;
    months.push({ month, ...totalsOf(inRange(jobs, start, end)) });
  }
  return months;
}

export type Earnings = {
  period: Period;
  // ISO start of the period, null for "all".
  from: string | null;
  totals: Totals;
  months: MonthTotals[];
};

// `jobs` are all the completed jobs of the provider of the last 6 months and of the period.
export function buildEarnings(period: Period, jobs: readonly CompletedJob[], now: Date): Earnings {
  const start = periodStart(period, now);
  return {
    period,
    from: start ? start.toISOString() : null,
    totals: totalsOf(inRange(jobs, start, new Date(now.getTime() + 1))),
    months: lastMonths(jobs, now),
  };
}

// The oldest moment the loader needs: the start of the 6 months and the start of the period.
export function earliestNeeded(period: Period, now: Date): Date | null {
  const months = startOfMonth(now, MONTHS_SHOWN - 1);
  const start = periodStart(period, now);
  if (period === 'all') return null;
  return start && start.getTime() < months.getTime() ? start : months;
}
