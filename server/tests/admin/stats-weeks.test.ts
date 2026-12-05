import { describe, expect, it } from 'vitest';

import { lastWeeks, WEEKS_SHOWN } from '@/lib/admin/weeks';

// Tunisia is at UTC+1 all year (no summer time), so midnight in Tunis is 23:00 UTC the day before.
// Dates used below (2026): 12-07 is a Monday, 12-06 a Sunday.

describe('lastWeeks: the weeks of the chart', () => {
  it('shows 8 weeks', () => {
    expect(WEEKS_SHOWN).toBe(8);
    expect(lastWeeks(new Date('2026-12-09T10:00:00Z'), WEEKS_SHOWN)).toHaveLength(8);
  });

  it('gives the Mondays of the last 8 weeks, oldest first, the last one being this week', () => {
    const weeks = lastWeeks(new Date('2026-12-09T10:00:00Z'), 8); // a Wednesday

    expect(weeks.map((week) => week.weekStart)).toEqual([
      '2026-10-19',
      '2026-10-26',
      '2026-11-02',
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2026-12-07',
    ]);
  });

  it('starts each week on Monday at midnight in Tunis (23:00 UTC the evening before)', () => {
    const [first, , , , , , , last] = lastWeeks(new Date('2026-12-09T10:00:00Z'), 8);

    expect(first.start.toISOString()).toBe('2026-10-18T23:00:00.000Z');
    expect(last.start.toISOString()).toBe('2026-12-06T23:00:00.000Z');
    expect(last.end.toISOString()).toBe('2026-12-13T23:00:00.000Z');
  });

  it('has no gap and no overlap: each week ends exactly when the next one starts', () => {
    const weeks = lastWeeks(new Date('2026-12-09T10:00:00Z'), 8);

    weeks.slice(0, -1).forEach((week, index) => {
      expect(week.end.getTime()).toBe(weeks[index + 1].start.getTime());
    });
    for (const week of weeks) {
      expect(week.end.getTime() - week.start.getTime()).toBe(7 * 24 * 60 * 60 * 1000);
    }
  });

  it('Sunday 23:59 in Tunis is still the old week, Monday 00:00 in Tunis is the new one', () => {
    const sundayLastMinute = new Date('2026-12-06T22:59:00Z'); // Sunday 23:59 in Tunis
    const mondayMidnight = new Date('2026-12-06T23:00:00Z'); // Monday 00:00 in Tunis

    expect(lastWeeks(sundayLastMinute, 1)[0].weekStart).toBe('2026-11-30');
    expect(lastWeeks(mondayMidnight, 1)[0].weekStart).toBe('2026-12-07');
  });

  it('follows the day of Tunis, not the day of UTC (Monday 00:30 in Tunis is still Sunday in UTC)', () => {
    const mondayJustAfterMidnight = new Date('2026-12-06T23:30:00Z'); // Mon 00:30 Tunis, Sun UTC

    expect(lastWeeks(mondayJustAfterMidnight, 1)[0].weekStart).toBe('2026-12-07');
  });

  it('a Monday morning and a Sunday evening', () => {
    expect(lastWeeks(new Date('2026-12-07T08:00:00Z'), 1)[0].weekStart).toBe('2026-12-07');
    expect(lastWeeks(new Date('2026-12-13T21:00:00Z'), 1)[0].weekStart).toBe('2026-12-07'); // Sun 22:00 Tunis
    expect(lastWeeks(new Date('2026-12-13T23:00:00Z'), 1)[0].weekStart).toBe('2026-12-14'); // Mon 00:00 Tunis
  });

  it('crosses the change of year', () => {
    const weeks = lastWeeks(new Date('2027-01-03T12:00:00Z'), 3); // a Sunday

    expect(weeks.map((week) => week.weekStart)).toEqual(['2026-12-14', '2026-12-21', '2026-12-28']);
    expect(weeks[2].end.toISOString()).toBe('2027-01-03T23:00:00.000Z');
  });

  it('works for a single week and for a zero count', () => {
    expect(lastWeeks(new Date('2026-12-09T10:00:00Z'), 1)).toHaveLength(1);
    expect(lastWeeks(new Date('2026-12-09T10:00:00Z'), 0)).toEqual([]);
  });

  it('gives the same weeks for any moment of the same week', () => {
    const moments = ['2026-12-06T23:00:00Z', '2026-12-08T12:00:00Z', '2026-12-13T22:59:59Z'].map(
      (iso) => lastWeeks(new Date(iso), 8).map((week) => week.weekStart),
    );

    expect(moments[1]).toEqual(moments[0]);
    expect(moments[2]).toEqual(moments[0]);
  });
});
