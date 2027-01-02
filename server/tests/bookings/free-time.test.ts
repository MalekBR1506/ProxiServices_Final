import { describe, expect, it, vi } from 'vitest';

import {
  checkNewTime,
  DEFAULT_JOB_MINUTES,
  durationOf,
  freeWindows,
  jobOf,
  type Job,
} from '@/lib/booking/free-time';
import { tunisToInstant } from '@/lib/booking/slots';

// slots.ts (time zone helpers) loads the database client: it is replaced, nothing here reads data.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

// The pure rules of the free times (lib/booking/free-time.ts): a new job among the others, with the
// duration of each job and the travel between two jobs. No database, no clock: times are minutes of one
// Monday in Tunis (UTC+1), so 9:00 is 08:00Z.
const DAY = '2027-01-11';
const at = (hour: number, minute = 0) => tunisToInstant(DAY, hour * 60 + minute);
const job = (
  from: [number, number],
  to: [number, number],
  travelToMin: number | null = null,
): Job => ({
  start: at(...from),
  end: at(...to),
  travelToMin,
});
const NOW = new Date('2027-01-01T00:00:00Z');
const TRAVEL = 20;

describe('the duration of a job', () => {
  it('is its own estimate, then the usual one of its service, then one hour', () => {
    expect(durationOf({ estimatedDurationMin: 45, service: { durationMin: 90 } })).toBe(45);
    expect(durationOf({ estimatedDurationMin: null, service: { durationMin: 90 } })).toBe(90);
    expect(durationOf({ estimatedDurationMin: null, service: { durationMin: null } })).toBe(60);
    expect(durationOf({ estimatedDurationMin: null, service: null })).toBe(DEFAULT_JOB_MINUTES);
  });

  it('gives the end of a booking', () => {
    const built = jobOf({
      scheduledAt: at(10),
      estimatedDurationMin: 90,
      travelTimeMin: 15,
      service: null,
    });
    expect(built.end.toISOString()).toBe(at(11, 30).toISOString());
    expect(built.travelToMin).toBe(15);
  });
});

describe('checkNewTime', () => {
  const check = (start: Date, durationMin: number, jobs: Job[], travelToMin = TRAVEL) =>
    checkNewTime({ start, durationMin, travelToMin, defaultTravelMin: TRAVEL }, jobs);

  it('accepts a job in an empty agenda', () => {
    expect(check(at(10), 60, [])).toBeNull();
  });

  it('needs the end of the job before, plus the travel, before the start', () => {
    const before = [job([9, 0], [10, 0])];
    expect(check(at(10, 20), 60, before)).toBeNull();
    expect(check(at(10, 19), 60, before)).toMatchObject({
      reason: 'NOT_ENOUGH_TIME_AFTER_PREVIOUS',
      neededMin: 20,
    });
  });

  it('needs the end of the new job, plus the travel to the next one, before the next one', () => {
    const next = [job([12, 0], [13, 0])];
    expect(check(at(10, 40), 60, next)).toBeNull(); // ends 11:40, +20 = 12:00
    expect(check(at(10, 41), 60, next)).toMatchObject({
      reason: 'NOT_ENOUGH_TIME_BEFORE_NEXT',
      neededMin: 20,
    });
  });

  it('uses the travel planned for the next job when it has one', () => {
    const next = [job([12, 0], [13, 0], 45)];
    expect(check(at(10, 15), 60, next)).toBeNull(); // ends 11:15, +45 = 12:00
    expect(check(at(10, 16), 60, next)).toMatchObject({
      reason: 'NOT_ENOUGH_TIME_BEFORE_NEXT',
      neededMin: 45,
    });
  });

  it('accepts a time between two jobs when both gaps are enough', () => {
    const jobs = [job([9, 0], [10, 0]), job([13, 0], [14, 0])];
    expect(check(at(11), 60, jobs)).toBeNull(); // 10:00+20 <= 11:00, 12:00+20 <= 13:00
    expect(check(at(11), 101, jobs)).toMatchObject({ reason: 'NOT_ENOUGH_TIME_BEFORE_NEXT' });
  });

  it('refuses a job that shares time with another, whatever the travel', () => {
    const jobs = [job([10, 0], [11, 0])];
    expect(check(at(10), 60, jobs, 0)).toMatchObject({ reason: 'OVERLAP' });
    expect(check(at(10, 30), 60, jobs, 0)).toMatchObject({ reason: 'OVERLAP' });
    expect(check(at(9, 30), 60, jobs, 0)).toMatchObject({ reason: 'OVERLAP' });
    expect(check(at(9), 240, jobs, 0)).toMatchObject({ reason: 'OVERLAP' });
  });

  it('lets two jobs touch when no travel is needed', () => {
    const jobs = [job([10, 0], [11, 0], 0)];
    expect(check(at(11), 60, jobs, 0)).toBeNull();
    expect(check(at(9), 60, jobs, 0)).toBeNull();
  });

  it('counts the jobs in the order of the agenda, whatever the order given', () => {
    const jobs = [job([13, 0], [14, 0]), job([9, 0], [10, 0])];
    expect(check(at(10, 10), 60, jobs)).toMatchObject({
      reason: 'NOT_ENOUGH_TIME_AFTER_PREVIOUS',
    });
  });
});

describe('freeWindows', () => {
  const day = [{ startMinute: 540, endMinute: 1080 }]; // 9:00 to 18:00
  const windows = (overrides: Partial<Parameters<typeof freeWindows>[0]> = {}) =>
    freeWindows({
      date: DAY,
      hours: day,
      timeOffs: [],
      jobs: [],
      durationMin: 60,
      travelToMin: TRAVEL,
      defaultTravelMin: TRAVEL,
      now: NOW,
      ...overrides,
    }).map((w) => [w.earliestStart.toISOString(), w.latestStart.toISOString()]);
  const span = (from: Date, to: Date) => [from.toISOString(), to.toISOString()];

  it('is one window from the opening to the last start that fits, with no jobs', () => {
    expect(windows()).toEqual([span(at(9), at(17))]);
  });

  it('is empty without working hours, or when the job is longer than the day', () => {
    expect(windows({ hours: [] })).toEqual([]);
    expect(windows({ durationMin: 600 })).toEqual([]);
    expect(windows({ durationMin: 540 })).toEqual([span(at(9), at(9))]);
  });

  it('leaves the travel around a job, and lets a start be at any minute', () => {
    // A job 12:00-13:00 (travel to it 20): the new job can end 11:40 (start up to 10:40) or start at 13:20.
    expect(windows({ jobs: [job([12, 0], [13, 0])] })).toEqual([
      span(at(9), at(10, 40)),
      span(at(13, 20), at(17)),
    ]);
  });

  it('uses the travel planned for a job, not the estimate', () => {
    expect(windows({ jobs: [job([12, 0], [13, 0], 45)] })).toEqual([
      span(at(9), at(10, 15)),
      span(at(13, 20), at(17)),
    ]);
  });

  it('can be empty between two jobs that are too close', () => {
    const jobs = [job([9, 0], [11, 0]), job([12, 0], [18, 0])];
    // Between them: 11:20 earliest, and the new job has to end by 11:40: no room for 60 minutes.
    expect(windows({ jobs })).toEqual([]);
    expect(windows({ jobs, durationMin: 20 })).toEqual([span(at(11, 20), at(11, 20))]);
  });

  it('agrees with checkNewTime at the edges of every window', () => {
    const jobs = [job([10, 0], [11, 0]), job([14, 0], [15, 30], 30)];
    for (const [earliest, latest] of windows({ jobs })) {
      for (const start of [new Date(earliest), new Date(latest)]) {
        expect(
          checkNewTime(
            { start, durationMin: 60, travelToMin: TRAVEL, defaultTravelMin: TRAVEL },
            jobs,
          ),
        ).toBeNull();
      }
      for (const start of [
        new Date(new Date(earliest).getTime() - 60_000),
        new Date(new Date(latest).getTime() + 60_000),
      ]) {
        const inside = start >= at(9) && start <= at(17);
        if (!inside) continue;
        expect(
          checkNewTime(
            { start, durationMin: 60, travelToMin: TRAVEL, defaultTravelMin: TRAVEL },
            jobs,
          ),
        ).not.toBeNull();
      }
    }
  });

  it('cuts what is less than 2 hours from now', () => {
    expect(windows({ now: at(9, 30) })).toEqual([span(at(11, 30), at(17))]);
    expect(windows({ now: at(16, 0) })).toEqual([]);
  });

  it('removes the starts that would meet a time off', () => {
    const timeOffs = [{ from: at(12), to: at(14) }];
    // A 60-minute job may not start after 11:00 (it would end after 12:00) and not before 14:00.
    expect(windows({ timeOffs })).toEqual([span(at(9), at(11)), span(at(14), at(17))]);
  });

  it('joins windows of working intervals that touch, and keeps a lunch break apart', () => {
    expect(
      windows({
        hours: [
          { startMinute: 540, endMinute: 720 },
          { startMinute: 720, endMinute: 1080 },
        ],
      }),
    ).toEqual([span(at(9), at(17))]);
    expect(
      windows({
        hours: [
          { startMinute: 540, endMinute: 720 },
          { startMinute: 840, endMinute: 1080 },
        ],
      }),
    ).toEqual([span(at(9), at(11)), span(at(14), at(17))]);
  });

  it('counts a job of the evening before that runs into the day', () => {
    const late: Job = {
      start: new Date(at(9).getTime() - 3 * 3_600_000),
      end: at(9, 10),
      travelToMin: null,
    };
    expect(windows({ jobs: [late] })).toEqual([span(at(9, 30), at(17))]);
  });
});
