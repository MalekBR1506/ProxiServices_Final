import {
  currentMonth,
  dayLevel,
  daysInMonth,
  defaultSelectedDay,
  hourText,
  isDayInTimeOff,
  monthCells,
  monthLabel,
  monthArrowIcon,
  shiftMonth,
} from '@/lib/agenda';

// The logic of the month agenda: the grid, the colour level, the time off, the month moves and Tunis time.

describe('month names and moves', () => {
  it('writes the month in French', () => {
    expect(monthLabel('2026-12')).toBe('Décembre 2026');
    expect(monthLabel('2027-02')).toBe('Février 2027');
    expect(monthLabel('2026-08')).toBe('Août 2026');
  });

  it('goes to the next and the previous month across years', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
    expect(shiftMonth('2026-05', 1)).toBe('2026-06');
    expect(shiftMonth('2026-05', -5)).toBe('2025-12');
  });

  it('knows the length of a month, with leap years', () => {
    expect(daysInMonth('2024-02')).toBe(29);
    expect(daysInMonth('2026-02')).toBe(28);
    expect(daysInMonth('2100-02')).toBe(28);
    expect(daysInMonth('2026-12')).toBe(31);
    expect(daysInMonth('2026-04')).toBe(30);
  });
});

describe('monthCells', () => {
  it('starts on Monday, with empty cells before the 1st', () => {
    // 1 December 2026 is a Tuesday: one empty cell.
    const cells = monthCells('2026-12');
    expect(cells[0]).toBeNull();
    expect(cells[1]).toBe('2026-12-01');
    expect(cells.filter((cell) => cell !== null)).toHaveLength(31);
  });

  it('puts a month that starts on Sunday in the last column', () => {
    // 1 March 2026 is a Sunday: six empty cells, then the 1st is the 7th cell.
    const cells = monthCells('2026-03');
    expect(cells.slice(0, 6).every((cell) => cell === null)).toBe(true);
    expect(cells[6]).toBe('2026-03-01');
  });

  it('puts a month that starts on Monday with no empty cell before it', () => {
    // 1 June 2026 is a Monday.
    expect(monthCells('2026-06')[0]).toBe('2026-06-01');
  });

  it('fills the last row, with February of a leap year', () => {
    for (const month of ['2024-02', '2026-02', '2026-12', '2026-03']) {
      expect(monthCells(month).length % 7).toBe(0);
    }
    const leap = monthCells('2024-02').filter((cell) => cell !== null);
    expect(leap.at(-1)).toBe('2024-02-29');
    // 1 February 2026 is a Sunday and has 28 days: exactly 5 rows with 6 + 28 = 34 -> 35 cells.
    expect(monthCells('2026-02')).toHaveLength(35);
  });
});

describe('dayLevel', () => {
  it('follows the thresholds 0, 1-2, 3-4, 5 and more', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 12].map(dayLevel)).toEqual([0, 1, 1, 2, 2, 3, 3, 3]);
  });
});

describe('isDayInTimeOff', () => {
  // Tunisia is UTC+1: 2026-12-21 starts at 2026-12-20T23:00:00Z.
  const oneDay = { from: '2026-12-20T23:00:00.000Z', to: '2026-12-21T23:00:00.000Z' };

  it('covers the days it overlaps', () => {
    expect(isDayInTimeOff('2026-12-21', [oneDay])).toBe(true);
    const several = { from: '2026-12-20T23:00:00.000Z', to: '2026-12-23T23:00:00.000Z' };
    expect(isDayInTimeOff('2026-12-22', [several])).toBe(true);
    expect(isDayInTimeOff('2026-12-23', [several])).toBe(true);
  });

  it('does not cover the day before it starts or the day after it ends at midnight', () => {
    expect(isDayInTimeOff('2026-12-20', [oneDay])).toBe(false);
    expect(isDayInTimeOff('2026-12-22', [oneDay])).toBe(false);
  });

  it('covers a day when the time off starts one minute before its end or ends one minute after its start', () => {
    expect(
      isDayInTimeOff('2026-12-21', [
        { from: '2026-12-21T22:59:00.000Z', to: '2026-12-22T09:00:00.000Z' },
      ]),
    ).toBe(true);
    expect(
      isDayInTimeOff('2026-12-21', [
        { from: '2026-12-20T10:00:00.000Z', to: '2026-12-20T23:01:00.000Z' },
      ]),
    ).toBe(true);
    // Ends exactly at the start of the day.
    expect(
      isDayInTimeOff('2026-12-21', [
        { from: '2026-12-20T10:00:00.000Z', to: '2026-12-20T23:00:00.000Z' },
      ]),
    ).toBe(false);
  });

  it('covers a day with a time off of a few hours inside it, and ignores an empty list', () => {
    expect(
      isDayInTimeOff('2026-12-21', [
        { from: '2026-12-21T08:00:00.000Z', to: '2026-12-21T11:00:00.000Z' },
      ]),
    ).toBe(true);
    expect(isDayInTimeOff('2026-12-21', [])).toBe(false);
  });
});

describe('Tunis time', () => {
  it('reads the hour of a booking in Tunis', () => {
    expect(hourText('2026-12-21T08:00:00.000Z')).toBe('09:00');
    expect(hourText('2026-12-20T22:59:00.000Z')).toBe('23:59');
    expect(hourText('2026-12-20T23:00:00.000Z')).toBe('00:00');
  });

  it('finds the month of today in Tunis, even just after midnight there', () => {
    expect(currentMonth(new Date('2026-12-31T22:59:00Z'))).toBe('2026-12');
    expect(currentMonth(new Date('2026-12-31T23:00:00Z'))).toBe('2027-01');
  });

  it('selects today only when the month shown is the current month', () => {
    const now = new Date('2026-12-21T10:00:00Z');
    expect(defaultSelectedDay('2026-12', now)).toBe('2026-12-21');
    expect(defaultSelectedDay('2027-01', now)).toBeNull();
  });
});

describe('monthArrowIcon', () => {
  it('points left for the previous month and right for the next one, left to right', () => {
    expect(monthArrowIcon('previous', false)).toBe('chevron-left');
    expect(monthArrowIcon('next', false)).toBe('chevron-right');
  });

  it('is mirrored in right to left', () => {
    expect(monthArrowIcon('previous', true)).toBe('chevron-right');
    expect(monthArrowIcon('next', true)).toBe('chevron-left');
  });
});
