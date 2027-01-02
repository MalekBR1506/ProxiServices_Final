import { describe, expect, it } from 'vitest';

import {
  buildEarnings,
  earliestNeeded,
  inRange,
  lastMonths,
  periodStart,
  startOfDay,
  startOfMonth,
  startOfWeek,
  totalsOf,
  type CompletedJob,
} from '@/lib/provider-earnings/aggregate';

// Tunisia is UTC+1 all year: 23:30Z on the 22nd is already the 23rd there.
const job = (iso: string, price: number | null = 40000): CompletedJob => ({
  completedAt: new Date(iso),
  finalPriceMillimes: price,
});

// Wednesday 23 December 2026, 10:00 in Tunisia.
const NOW = new Date('2026-12-23T09:00:00Z');

describe('the start of a day, a week and a month in Tunisia time', () => {
  it('starts the day at 00:00 Tunisia (23:00Z the day before)', () => {
    expect(startOfDay(NOW).toISOString()).toBe('2026-12-22T23:00:00.000Z');
    expect(startOfDay(new Date('2026-12-22T23:30:00Z')).toISOString()).toBe(
      '2026-12-22T23:00:00.000Z',
    );
    expect(startOfDay(new Date('2026-12-22T22:59:00Z')).toISOString()).toBe(
      '2026-12-21T23:00:00.000Z',
    );
  });

  it('starts the week on Monday', () => {
    expect(startOfWeek(NOW).toISOString()).toBe('2026-12-20T23:00:00.000Z'); // Monday 21 December
    // Monday itself, and Sunday (the last day of the week).
    expect(startOfWeek(new Date('2026-12-21T10:00:00Z')).toISOString()).toBe(
      '2026-12-20T23:00:00.000Z',
    );
    expect(startOfWeek(new Date('2026-12-27T10:00:00Z')).toISOString()).toBe(
      '2026-12-20T23:00:00.000Z',
    );
  });

  it('starts the month on the 1st, and goes back over a year', () => {
    expect(startOfMonth(NOW).toISOString()).toBe('2026-11-30T23:00:00.000Z');
    expect(startOfMonth(NOW, 2).toISOString()).toBe('2026-09-30T23:00:00.000Z');
    expect(startOfMonth(NOW, 12).toISOString()).toBe('2025-11-30T23:00:00.000Z');
  });

  it('gives no start for "all"', () => {
    expect(periodStart('all', NOW)).toBeNull();
    expect(periodStart('day', NOW)).toEqual(startOfDay(NOW));
  });
});

describe('totalsOf', () => {
  it('counts the jobs, the priced ones, the total and the average', () => {
    expect(
      totalsOf([job('2026-12-01T10:00:00Z', 40000), job('2026-12-02T10:00:00Z', 25000)]),
    ).toEqual({
      jobs: 2,
      pricedJobs: 2,
      totalMillimes: 65000,
      averageMillimes: 32500,
    });
  });

  it('leaves the jobs without a price out of the money and of the average', () => {
    expect(
      totalsOf([job('2026-12-01T10:00:00Z', 30000), job('2026-12-02T10:00:00Z', null)]),
    ).toEqual({
      jobs: 2,
      pricedJobs: 1,
      totalMillimes: 30000,
      averageMillimes: 30000,
    });
  });

  it('has no average for no job or no price, and rounds to a millime', () => {
    expect(totalsOf([])).toEqual({
      jobs: 0,
      pricedJobs: 0,
      totalMillimes: 0,
      averageMillimes: null,
    });
    expect(totalsOf([job('2026-12-01T10:00:00Z', null)]).averageMillimes).toBeNull();
    expect(
      totalsOf([
        job('2026-12-01T10:00:00Z', 1),
        job('2026-12-01T11:00:00Z', 1),
        job('2026-12-01T12:00:00Z', 2),
      ]).averageMillimes,
    ).toBe(1);
  });
});

describe('inRange', () => {
  it('includes the start and excludes the end', () => {
    const start = new Date('2026-12-22T23:00:00Z');
    const jobs = [
      job('2026-12-22T22:59:59Z'),
      job('2026-12-22T23:00:00Z'),
      job('2026-12-23T09:00:00Z'),
    ];

    expect(inRange(jobs, start, new Date('2026-12-23T09:00:00Z'))).toEqual([jobs[1]]);
    expect(inRange(jobs, null, new Date('2027-01-01T00:00:00Z'))).toHaveLength(3);
  });
});

describe('lastMonths', () => {
  it('gives 6 months, the oldest first and the current last, with zeros for an empty month', () => {
    const months = lastMonths([job('2026-12-05T10:00:00Z', 50000)], NOW);

    expect(months.map((month) => month.month)).toEqual([
      '2026-07',
      '2026-08',
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
    ]);
    expect(months[5]).toMatchObject({ jobs: 1, totalMillimes: 50000 });
    expect(months[0]).toEqual({
      month: '2026-07',
      jobs: 0,
      pricedJobs: 0,
      totalMillimes: 0,
      averageMillimes: null,
    });
  });

  it('puts a job in the month of Tunisia: 23:30Z on 30 November is December there', () => {
    const months = lastMonths(
      [job('2026-11-30T22:59:00Z', 10000), job('2026-11-30T23:30:00Z', 20000)],
      NOW,
    );

    expect(months[4]).toMatchObject({ month: '2026-11', totalMillimes: 10000 });
    expect(months[5]).toMatchObject({ month: '2026-12', totalMillimes: 20000 });
  });

  it('crosses the new year', () => {
    const months = lastMonths([], new Date('2027-02-10T10:00:00Z'));

    expect(months.map((month) => month.month)).toEqual([
      '2026-09',
      '2026-10',
      '2026-11',
      '2026-12',
      '2027-01',
      '2027-02',
    ]);
  });

  it('ignores a job older than 6 months', () => {
    expect(lastMonths([job('2026-06-30T10:00:00Z')], NOW).every((month) => month.jobs === 0)).toBe(
      true,
    );
  });
});

describe('buildEarnings', () => {
  const jobs = [
    job('2026-12-23T08:00:00Z', 40000), // today
    job('2026-12-21T10:00:00Z', 30000), // Monday: this week
    job('2026-12-05T10:00:00Z', 20000), // this month
    job('2026-10-10T10:00:00Z', 10000), // older
  ];

  it.each([
    ['day', 1, 40000],
    ['week', 2, 70000],
    ['month', 3, 90000],
    ['all', 4, 100000],
  ] as const)('%s: %i jobs, %i millimes', (period, count, total) => {
    const earnings = buildEarnings(period, jobs, NOW);

    expect(earnings.totals.jobs).toBe(count);
    expect(earnings.totals.totalMillimes).toBe(total);
    expect(earnings.period).toBe(period);
  });

  it('says where the period starts, and always sends the 6 months', () => {
    expect(buildEarnings('day', jobs, NOW).from).toBe('2026-12-22T23:00:00.000Z');
    expect(buildEarnings('all', jobs, NOW).from).toBeNull();
    expect(buildEarnings('day', jobs, NOW).months).toHaveLength(6);
  });

  it('does not count a job completed after now', () => {
    expect(buildEarnings('all', [job('2026-12-24T10:00:00Z')], NOW).totals.jobs).toBe(0);
  });
});

describe('earliestNeeded', () => {
  it('reads from the 6 months back, and everything for "all"', () => {
    expect(earliestNeeded('day', NOW)).toEqual(startOfMonth(NOW, 5));
    expect(earliestNeeded('month', NOW)).toEqual(startOfMonth(NOW, 5));
    expect(earliestNeeded('all', NOW)).toBeNull();
  });
});
