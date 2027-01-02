import {
  isPausedNow,
  lastPausedDay,
  PAUSE_PRESETS,
  pauseStatusText,
  pauseUntil,
  type PauseState,
} from '@/lib/pause';
import { isProviderPaused } from '@/lib/providers';

// "Now" for the presets: Tuesday 22 December 2026, 15:40 on the phone.
const NOW = new Date(2026, 11, 22, 15, 40, 0);

describe('pauseUntil (the presets, no date picker)', () => {
  it('"Jusqu\'à demain" lasts the whole of tomorrow: it ends at midnight after tomorrow', () => {
    expect(pauseUntil('tomorrow', NOW)).toBe(new Date(2026, 11, 24).toISOString());
    // Chosen at 23:50, it still lasts a whole day, not ten minutes.
    expect(pauseUntil('tomorrow', new Date(2026, 11, 22, 23, 50))).toBe(
      new Date(2026, 11, 24).toISOString(),
    );
  });

  it('3 days and 1 week end at the end of the last day', () => {
    expect(pauseUntil('threeDays', NOW)).toBe(new Date(2026, 11, 26).toISOString());
    expect(pauseUntil('week', NOW)).toBe(new Date(2026, 11, 30).toISOString());
  });

  it('goes over the end of the month and of the year', () => {
    expect(pauseUntil('week', new Date(2026, 11, 28, 9, 0))).toBe(
      new Date(2027, 0, 5).toISOString(),
    );
  });

  it('"Jusqu\'à mon retour" has no end date', () => {
    expect(pauseUntil('untilBack', NOW)).toBeNull();
  });

  it('offers the four choices, "until I come back" last', () => {
    expect(PAUSE_PRESETS).toEqual(['tomorrow', 'threeDays', 'week', 'untilBack']);
  });
});

describe('lastPausedDay (the date under the switch)', () => {
  it('shows the last day of the pause: a pause that ends at midnight belongs to the day before', () => {
    const last = new Date(lastPausedDay(new Date(2026, 11, 24).toISOString()));
    expect([last.getFullYear(), last.getMonth(), last.getDate()]).toEqual([2026, 11, 23]);
  });

  it('keeps the day of an end date that is not at midnight', () => {
    const last = new Date(lastPausedDay(new Date(2026, 11, 24, 15, 0).toISOString()));
    expect(last.getDate()).toBe(24);
  });

  it('gives back a text that is not a date as it is', () => {
    expect(lastPausedDay('soon')).toBe('soon');
  });
});

describe('isPausedNow', () => {
  const paused = (until: string | null): PauseState => ({ paused: true, until });

  it('is false for an available provider', () => {
    expect(isPausedNow({ paused: false, until: null }, NOW)).toBe(false);
  });

  it('is true until the end date, and false once it has passed', () => {
    expect(isPausedNow(paused(new Date(2026, 11, 23).toISOString()), NOW)).toBe(true);
    expect(isPausedNow(paused(new Date(2026, 11, 22, 15, 0).toISOString()), NOW)).toBe(false);
  });

  it('is true "until I come back"', () => {
    expect(isPausedNow(paused(null), NOW)).toBe(true);
  });
});

describe('pauseStatusText', () => {
  it('says the provider can be found when available', () => {
    expect(pauseStatusText({ paused: false, until: null }, NOW)).toEqual({
      key: 'pause.availableHint',
    });
  });

  it('gives the end date of the pause, or "until you come back"', () => {
    const until = new Date(2026, 11, 25).toISOString();
    expect(pauseStatusText({ paused: true, until }, NOW)).toEqual({
      key: 'pause.pausedUntil',
      until,
    });
    expect(pauseStatusText({ paused: true, until: null }, NOW)).toEqual({
      key: 'pause.pausedUntilBack',
    });
  });

  it('is "available" again once the end date has passed', () => {
    const until = new Date(2026, 11, 22, 8, 0).toISOString();
    expect(pauseStatusText({ paused: true, until }, NOW)).toEqual({ key: 'pause.availableHint' });
  });
});

describe('isProviderPaused (the page of a provider)', () => {
  it('turns the booking button off only for a paused provider', () => {
    expect(isProviderPaused({ paused: true })).toBe(true);
    expect(isProviderPaused({ paused: false })).toBe(false);
    // An older server does not send the field: the provider can be booked.
    expect(isProviderPaused({})).toBe(false);
  });
});
