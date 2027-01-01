import {
  addDays,
  availabilityBody,
  dayLabel,
  daysFrom,
  describeTimeOff,
  formatMinutes,
  invalidWeekdays,
  isDirty,
  parseTime,
  rowsFromAvailability,
  timeOptions,
  tunisDate,
  tunisToInstant,
  wholeDaysRange,
} from '@/lib/schedule';

// The pure logic of the weekly hours and the days off: times, rows, body, and days in Tunis time.

describe('formatMinutes and parseTime', () => {
  it('writes and reads HH:MM, with 24:00 for the end of the day', () => {
    expect(formatMinutes(0)).toBe('00:00');
    expect(formatMinutes(540)).toBe('09:00');
    expect(formatMinutes(1410)).toBe('23:30');
    expect(formatMinutes(1440)).toBe('24:00');
    expect(parseTime('09:00')).toBe(540);
    expect(parseTime('24:00')).toBe(1440);
  });

  it('refuses what is not a time', () => {
    for (const text of ['9:00', '25:00', '24:30', '09:60', 'abc', '']) {
      expect(parseTime(text)).toBeNull();
    }
  });
});

describe('timeOptions', () => {
  it('starts from 06:00 to 23:30 and ends from 06:30 to 24:00, every 30 minutes', () => {
    const starts = timeOptions('start');
    expect(starts[0]).toBe(360);
    expect(starts.at(-1)).toBe(1410);
    expect(starts).toHaveLength(36);
    const ends = timeOptions('end');
    expect(ends[0]).toBe(390);
    expect(ends.at(-1)).toBe(1440);
    expect(ends).toHaveLength(36);
  });

  it('adds a time that is set but not in the list, in order', () => {
    expect(timeOptions('start', 8 * 60 + 15)).toContain(495);
    const sorted = timeOptions('start', 495);
    expect(sorted).toEqual([...sorted].sort((a, b) => a - b));
    expect(timeOptions('start', 540)).toHaveLength(36);
  });
});

describe('rows and body', () => {
  const saved = [
    { weekday: 0, startMinute: 600, endMinute: 720 },
    { weekday: 1, startMinute: 480, endMinute: 1080 },
  ];

  it('makes 7 rows, Monday first and Sunday last', () => {
    const rows = rowsFromAvailability(saved);
    expect(rows.map((row) => row.weekday)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(rows[0]).toEqual({ weekday: 1, enabled: true, startMinute: 480, endMinute: 1080 });
    expect(rows[6]).toEqual({ weekday: 0, enabled: true, startMinute: 600, endMinute: 720 });
  });

  it('puts the other days off with 09:00 to 17:00 ready', () => {
    const rows = rowsFromAvailability(saved);
    expect(rows[1]).toEqual({ weekday: 2, enabled: false, startMinute: 540, endMinute: 1020 });
  });

  it('keeps the first interval when a weekday has several', () => {
    const rows = rowsFromAvailability([
      { weekday: 1, startMinute: 840, endMinute: 900 },
      { weekday: 1, startMinute: 480, endMinute: 720 },
    ]);
    expect(rows[0]).toMatchObject({ enabled: true, startMinute: 480, endMinute: 720 });
  });

  it('sends only the days that are on, sorted by weekday', () => {
    expect(availabilityBody(rowsFromAvailability(saved))).toEqual({
      availability: [
        { weekday: 0, startMinute: 600, endMinute: 720 },
        { weekday: 1, startMinute: 480, endMinute: 1080 },
      ],
    });
    expect(availabilityBody(rowsFromAvailability([]))).toEqual({ availability: [] });
  });

  it('finds the days on whose end is not after the start', () => {
    const rows = rowsFromAvailability(saved).map((row) =>
      row.weekday === 1 ? { ...row, endMinute: 480 } : row,
    );
    expect(invalidWeekdays(rows)).toEqual([1]);
    const off = rows.map((row) => (row.weekday === 1 ? { ...row, enabled: false } : row));
    expect(invalidWeekdays(off)).toEqual([]);
  });

  it('knows when the rows are not what the server has', () => {
    const rows = rowsFromAvailability(saved);
    expect(isDirty(rows, saved)).toBe(false);
    expect(
      isDirty(
        rows.map((r) => (r.weekday === 2 ? { ...r, enabled: true } : r)),
        saved,
      ),
    ).toBe(true);
    // Changing the hours of a day that is off is not a change.
    expect(
      isDirty(
        rows.map((r) => (r.weekday === 2 ? { ...r, startMinute: 600 } : r)),
        saved,
      ),
    ).toBe(false);
  });
});

describe('days in Tunis time', () => {
  it('converts Tunis time to an instant (UTC+1 in winter, no fixed offset in the code)', () => {
    expect(tunisToInstant('2026-12-21', 0).toISOString()).toBe('2026-12-20T23:00:00.000Z');
    expect(tunisToInstant('2026-12-21', 540).toISOString()).toBe('2026-12-21T08:00:00.000Z');
    expect(tunisToInstant('2026-12-21', 1440).toISOString()).toBe('2026-12-21T23:00:00.000Z');
  });

  it('reads the Tunis day of an instant', () => {
    expect(tunisDate(new Date('2026-12-20T23:30:00.000Z'))).toBe('2026-12-21');
    expect(tunisDate(new Date('2026-12-20T22:30:00.000Z'))).toBe('2026-12-20');
  });

  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(daysFrom('2026-12-30', 3)).toEqual(['2026-12-30', '2026-12-31', '2027-01-01']);
  });

  it('writes a day in French', () => {
    expect(dayLabel('2026-12-21')).toBe('lun. 21 déc. 2026');
  });
});

describe('wholeDaysRange and describeTimeOff', () => {
  it('goes from midnight of the first day to midnight after the last day', () => {
    expect(wholeDaysRange('2026-12-21', '2026-12-21')).toEqual({
      from: '2026-12-20T23:00:00.000Z',
      to: '2026-12-21T23:00:00.000Z',
    });
    expect(wholeDaysRange('2026-12-21', '2026-12-23').to).toBe('2026-12-23T23:00:00.000Z');
  });

  it('reads back as one day or a range', () => {
    const one = wholeDaysRange('2026-12-21', '2026-12-21');
    expect(describeTimeOff(one.from, one.to)).toBe('lun. 21 déc. 2026');
    const several = wholeDaysRange('2026-12-21', '2026-12-23');
    expect(describeTimeOff(several.from, several.to)).toBe('lun. 21 déc. 2026 → mer. 23 déc. 2026');
  });

  it('shows the hours when the time off does not start and end at midnight', () => {
    expect(describeTimeOff('2026-12-21T08:00:00.000Z', '2026-12-21T11:00:00.000Z')).toBe(
      'lun. 21 déc. 2026 09:00 → lun. 21 déc. 2026 12:00',
    );
  });
});
