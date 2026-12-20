import { describe, expect, it } from 'vitest';

import { checkSlot } from '@/lib/booking/slot';

// 6 December 2026, 11:00 in Tunisia (UTC+1).
const NOW = new Date('2026-12-06T10:00:00.000Z');

// A moment written in Tunisia time.
const tunis = (day: string, time: string) => new Date(`${day}T${time}+01:00`);

describe('checkSlot: the time of the day', () => {
  it.each([
    ['06:30:00', 'invalid-slot'],
    ['07:00:00', null],
    ['07:15:00', 'invalid-slot'],
    ['07:30:00', null],
    ['20:00:00', null],
    ['20:30:00', 'invalid-slot'],
    ['23:30:00', 'invalid-slot'],
    ['02:00:00', 'invalid-slot'],
    ['09:00:01', 'invalid-slot'],
    ['09:00:00.500', 'invalid-slot'],
  ])('%s tomorrow gives %s', (time, expected) => {
    expect(checkSlot(tunis('2026-12-07', time), NOW)).toBe(expected);
  });

  it('refuses a slot of today that has passed, or less than 2 hours from now', () => {
    expect(checkSlot(tunis('2026-12-06', '10:30:00'), NOW)).toBe('invalid-slot');
    expect(checkSlot(tunis('2026-12-06', '11:00:00'), NOW)).toBe('invalid-slot');
    expect(checkSlot(tunis('2026-12-06', '12:30:00'), NOW)).toBe('invalid-slot');
    expect(checkSlot(tunis('2026-12-06', '13:00:00'), NOW)).toBeNull();
  });

  it('counts the 2 hours to the millisecond', () => {
    const just = new Date(NOW.getTime() + 1);
    expect(checkSlot(tunis('2026-12-06', '13:00:00'), just)).toBe('invalid-slot');
  });
});

describe('checkSlot: the day', () => {
  it.each([
    ['2026-12-06', '13:00:00', null],
    ['2027-01-03', '07:00:00', null],
    ['2027-01-03', '20:00:00', null],
    ['2027-01-04', '07:00:00', 'out-of-range'],
    ['2026-12-05', '12:00:00', 'out-of-range'],
    ['2028-12-07', '12:00:00', 'out-of-range'],
  ])('%s %s gives %s', (day, time, expected) => {
    expect(checkSlot(tunis(day, time), NOW)).toBe(expected);
  });

  it('counts the days in Tunisia time around midnight', () => {
    // 23:30 UTC on 6 December is already 00:30 on 7 December in Tunisia.
    const late = new Date('2026-12-06T23:30:00.000Z');
    expect(checkSlot(tunis('2026-12-06', '20:00:00'), late)).toBe('out-of-range');
    expect(checkSlot(tunis('2027-01-04', '07:00:00'), late)).toBeNull();
  });
});
