import { formatNumber, formatPrice, LOCALES, currentLanguage } from '@/lib/format';
import type { AppLanguage } from '@/i18n';

// The "Activité" screen of a provider (M22): the types of GET /api/provider/earnings and the small pure
// functions that prepare the numbers and the bars. Tested in __tests__/earnings.test.ts.

export const EARNINGS_PERIODS = ['day', 'week', 'month', 'all'] as const;
export type EarningsPeriod = (typeof EARNINGS_PERIODS)[number];

export type MonthTotals = {
  // "2026-12"
  month: string;
  jobs: number;
  pricedJobs: number;
  totalMillimes: number;
  averageMillimes: number | null;
};

export type Earnings = {
  period: EarningsPeriod;
  from: string | null;
  jobs: number;
  pricedJobs: number;
  totalMillimes: number;
  averageMillimes: number | null;
  months: MonthTotals[];
};

export function earningsPath(period: EarningsPeriod): string {
  return `/api/provider/earnings?period=${period}`;
}

// 45000 millimes -> "45 DT". Nothing to show (null) gives a dash: an average with no priced job.
export function formatMillimes(millimes: number | null, language?: AppLanguage): string {
  if (millimes === null || !Number.isFinite(millimes)) return '–';
  return formatPrice(millimes / 1000, language) || '–';
}

export function formatJobs(jobs: number, language?: AppLanguage): string {
  return formatNumber(jobs, language);
}

// "2026-12" -> "déc." (fr), "Dec" (en), "ديسمبر" (ar), in the language of the app. A bad value is empty.
export function monthLabel(month: string, language: AppLanguage = currentLanguage()): string {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(month);
  if (!match) return '';
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  try {
    return new Intl.DateTimeFormat(LOCALES[language], { month: 'short', timeZone: 'UTC' }).format(
      date,
    );
  } catch {
    return match[2];
  }
}

export const MIN_BAR_HEIGHT = 4;

// The height of each bar in pixels: the biggest month fills `maxHeight`; a month with money has at least
// MIN_BAR_HEIGHT so it never disappears; a month with nothing has 0.
export function barHeights(months: readonly MonthTotals[], maxHeight: number): number[] {
  const largest = Math.max(0, ...months.map((month) => month.totalMillimes));
  return months.map(({ totalMillimes }) => {
    if (largest <= 0 || totalMillimes <= 0) return 0;
    return Math.max(MIN_BAR_HEIGHT, Math.round((totalMillimes / largest) * maxHeight));
  });
}

// The index of the biggest month (the last one wins a tie: the most recent), or -1 without any money.
export function peakIndex(months: readonly MonthTotals[]): number {
  let best = -1;
  let bestTotal = 0;
  months.forEach(({ totalMillimes }, index) => {
    if (totalMillimes > 0 && totalMillimes >= bestTotal) {
      best = index;
      bestTotal = totalMillimes;
    }
  });
  return best;
}

// true when no job was ever completed in the 6 months and in the period: the screen shows its empty state.
export function hasNoActivity(earnings: Earnings): boolean {
  return earnings.jobs === 0 && earnings.months.every((month) => month.jobs === 0);
}
