import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  EARNINGS_PERIODS,
  barHeights,
  earningsPath,
  formatMillimes,
  hasNoActivity,
  monthLabel,
  peakIndex,
  MIN_BAR_HEIGHT,
  type Earnings,
  type MonthTotals,
} from '@/lib/earnings';

const month = (
  name: string,
  totalMillimes: number,
  jobs = totalMillimes > 0 ? 1 : 0,
): MonthTotals => ({
  month: name,
  jobs,
  pricedJobs: jobs,
  totalMillimes,
  averageMillimes: jobs > 0 ? totalMillimes / jobs : null,
});

describe('earningsPath', () => {
  it('asks the period to the server', () => {
    expect(earningsPath('week')).toBe('/api/provider/earnings?period=week');
    expect(EARNINGS_PERIODS).toEqual(['day', 'week', 'month', 'all']);
  });
});

describe('formatMillimes', () => {
  it('shows dinars: 1 DT = 1000 millimes', () => {
    expect(formatMillimes(45000, 'en')).toContain('45');
    expect(formatMillimes(45000, 'en')).toContain('DT');
    expect(formatMillimes(0, 'en')).toContain('0');
  });

  it('keeps the millimes as decimals', () => {
    expect(formatMillimes(12500, 'en')).toContain('12.5');
  });

  it('gives a dash when there is nothing to show', () => {
    expect(formatMillimes(null)).toBe('–');
    expect(formatMillimes(Number.NaN)).toBe('–');
  });
});

describe('monthLabel', () => {
  it('names the month in the language', () => {
    expect(monthLabel('2026-12', 'en')).toBe('Dec');
    expect(monthLabel('2026-12', 'fr').toLowerCase()).toContain('déc');
  });

  it('is empty for a value that is not a month', () => {
    expect(monthLabel('2026-13', 'en')).toBe('');
    expect(monthLabel('soon', 'en')).toBe('');
  });
});

describe('barHeights', () => {
  it('gives the whole height to the biggest month and a share to the others', () => {
    expect(barHeights([month('a', 100), month('b', 50), month('c', 0)], 100)).toEqual([100, 50, 0]);
  });

  it('keeps a small month visible', () => {
    expect(barHeights([month('a', 100000), month('b', 1)], 100)[1]).toBe(MIN_BAR_HEIGHT);
  });

  it('draws nothing when nobody earned anything', () => {
    expect(barHeights([month('a', 0), month('b', 0)], 100)).toEqual([0, 0]);
    expect(barHeights([], 100)).toEqual([]);
  });
});

describe('peakIndex', () => {
  it('is the biggest month, the most recent one on a tie', () => {
    expect(peakIndex([month('a', 10), month('b', 30), month('c', 30), month('d', 5)])).toBe(2);
  });

  it('is -1 without any money', () => {
    expect(peakIndex([month('a', 0)])).toBe(-1);
  });
});

describe('hasNoActivity', () => {
  const base: Earnings = {
    period: 'week',
    from: null,
    jobs: 0,
    pricedJobs: 0,
    totalMillimes: 0,
    averageMillimes: null,
    months: [month('a', 0), month('b', 0)],
  };

  it('is true with no job in the period and in the 6 months', () => {
    expect(hasNoActivity(base)).toBe(true);
  });

  it('is false when a month has a job, even if the period has none (the chart still tells something)', () => {
    expect(hasNoActivity({ ...base, months: [month('a', 5000)] })).toBe(false);
  });
});

describe('the texts of the screen', () => {
  it.each([
    ['fr', fr],
    ['en', en],
    ['ar', ar],
  ])('%s has every text', (_language, dictionary) => {
    const activity = (dictionary as unknown as { activity: Record<string, unknown> }).activity;
    for (const key of [
      'title',
      'jobs',
      'earned',
      'average',
      'chartTitle',
      'showNumbers',
      'emptyTitle',
    ]) {
      expect(typeof activity[key]).toBe('string');
    }
    const periods = activity.periods as Record<string, string>;
    for (const period of EARNINGS_PERIODS) expect(typeof periods[period]).toBe('string');
  });
});
