import { describe, expect, it } from 'vitest';

import { statsWindow } from '@/lib/admin/periods';

// The windows of GET /api/admin/stats?period=...: no database, only dates. Tunisia is UTC+1 all year
// (no summer time today), so midnight in Tunis is 23:00 UTC the day before.

const WEDNESDAY = new Date('2026-12-09T10:00:00Z');
const labels = (period: '7d' | '30d' | '12m', now: Date) =>
  statsWindow(period, now).buckets.map((bucket) => bucket.label);

describe('statsWindow: 7d', () => {
  it('is the last 7 days, today included, one bucket per day', () => {
    const window = statsWindow('7d', WEDNESDAY);

    expect(window.unit).toBe('day');
    expect(window.from).toBe('2026-12-03');
    expect(window.to).toBe('2026-12-09');
    expect(labels('7d', WEDNESDAY)).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
  });

  it('starts and ends at midnight in Tunis (23:00 UTC the day before)', () => {
    const window = statsWindow('7d', WEDNESDAY);

    expect(window.start.toISOString()).toBe('2026-12-02T23:00:00.000Z');
    expect(window.end.toISOString()).toBe('2026-12-09T23:00:00.000Z');
    expect(window.buckets[0].start.toISOString()).toBe('2026-12-02T23:00:00.000Z');
    expect(window.buckets[6].end.toISOString()).toBe('2026-12-09T23:00:00.000Z');
  });

  it('follows the day of Tunis: at 23:30 UTC it is already tomorrow in Tunis', () => {
    const lateEvening = new Date('2026-12-09T23:30:00Z'); // Thursday 10 December, 00:30 in Tunis

    expect(statsWindow('7d', lateEvening).to).toBe('2026-12-10');
    expect(statsWindow('7d', new Date('2026-12-09T22:59:59Z')).to).toBe('2026-12-09');
  });
});

describe('statsWindow: 30d', () => {
  it('is the last 30 days, cut in weeks that start on Monday', () => {
    const window = statsWindow('30d', WEDNESDAY);

    expect(window.unit).toBe('week');
    expect(window.from).toBe('2026-11-10'); // a Tuesday
    expect(window.to).toBe('2026-12-09');
    expect(labels('30d', WEDNESDAY)).toEqual([
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
    ]);
    for (const label of labels('30d', WEDNESDAY)) {
      expect(new Date(`${label}T00:00:00Z`).getUTCDay()).toBe(1); // Monday
    }
  });

  it('cuts the first week at the start of the period, so nothing before it counts', () => {
    const [first, second] = statsWindow('30d', WEDNESDAY).buckets;

    expect(first.label).toBe('2026-11-09');
    expect(first.start.toISOString()).toBe('2026-11-09T23:00:00.000Z'); // Tuesday 10 November, Tunis
    expect(first.end.toISOString()).toBe('2026-11-15T23:00:00.000Z'); // Monday 16 November, Tunis
    expect(second.start.toISOString()).toBe('2026-11-15T23:00:00.000Z');
  });

  it('a week starts on Monday at 00:00 in Tunis, even on a Monday', () => {
    const monday = new Date('2026-12-06T23:00:00Z'); // Monday 7 December, 00:00 in Tunis
    const window = statsWindow('30d', monday);

    expect(window.to).toBe('2026-12-07');
    expect(window.buckets.at(-1)?.label).toBe('2026-12-07');
    expect(window.buckets.at(-1)?.start.toISOString()).toBe('2026-12-06T23:00:00.000Z');
    // One second before, it is still Sunday in Tunis: the last week is the one of 30 November.
    expect(statsWindow('30d', new Date('2026-12-06T22:59:59Z')).buckets.at(-1)?.label).toBe(
      '2026-11-30',
    );
  });
});

describe('statsWindow: 12m', () => {
  it('is this month and the 11 before, from the 1st, one bucket per month', () => {
    const window = statsWindow('12m', WEDNESDAY);

    expect(window.unit).toBe('month');
    expect(window.from).toBe('2026-01-01');
    expect(window.to).toBe('2026-12-09');
    expect(labels('12m', WEDNESDAY)).toEqual(
      ['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'].map(
        (month) => `2026-${month}-01`,
      ),
    );
  });

  it('crosses the change of year', () => {
    expect(labels('12m', new Date('2027-02-15T12:00:00Z'))).toEqual([
      '2026-03-01',
      '2026-04-01',
      '2026-05-01',
      '2026-06-01',
      '2026-07-01',
      '2026-08-01',
      '2026-09-01',
      '2026-10-01',
      '2026-11-01',
      '2026-12-01',
      '2027-01-01',
      '2027-02-01',
    ]);
  });

  it('on the 1st of January at 00:30 in Tunis, the year has changed', () => {
    const window = statsWindow('12m', new Date('2026-12-31T23:30:00Z'));

    expect(window.to).toBe('2027-01-01');
    expect(window.from).toBe('2026-02-01');
  });
});

describe('statsWindow: every period', () => {
  it.each(['7d', '30d', '12m'] as const)(
    '%s: the buckets touch each other and cover exactly the period',
    (period) => {
      const window = statsWindow(period, WEDNESDAY);

      expect(window.buckets[0].start).toEqual(window.start);
      expect(window.buckets.at(-1)?.end).toEqual(window.end);
      window.buckets.slice(1).forEach((bucket, index) => {
        expect(bucket.start).toEqual(window.buckets[index].end);
      });
    },
  );
});
