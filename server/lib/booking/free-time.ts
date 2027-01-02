import { MIN_NOTICE_MS } from './slot';
import type { Hours, TimeOffPeriod } from './slots';
import { tunisToInstant } from './slots';

// Is a provider free at a given time, taking the other jobs into account? (M41, docs/bookings.md, "Free
// times"). A job is not a point: it lasts, and the provider needs time to get from one job to the next.
// So a new job at `start` is possible when
//   - the job before it ends, plus the travel to the new job, at or before `start`; and
//   - the new job ends, plus the travel to the job after it, at or before the start of that job.
// There is no grid of 30 minutes here: any minute can be a start. The functions are pure (no database,
// no clock, no network), the data is in free-times.ts.

const MS_PER_MINUTE = 60_000;

// A job without a planned duration (no `estimatedDurationMin` on the booking and no `durationMin` on its
// service) is counted as one hour.
export const DEFAULT_JOB_MINUTES = 60;

// A job that is already in the agenda. `travelToMin` is the travel time planned to get to it (the
// `travelTimeMin` of the booking): null when nobody gave it.
export type Job = Readonly<{ start: Date; end: Date; travelToMin: number | null }>;

export type JobRow = Readonly<{
  scheduledAt: Date;
  estimatedDurationMin: number | null;
  travelTimeMin: number | null;
  service: { durationMin: number | null } | null;
}>;

// The duration of a booking: its own estimate, else the usual one of its service, else one hour.
export function durationOf(row: Pick<JobRow, 'estimatedDurationMin' | 'service'>): number {
  return row.estimatedDurationMin ?? row.service?.durationMin ?? DEFAULT_JOB_MINUTES;
}

export function jobOf(row: JobRow): Job {
  return {
    start: row.scheduledAt,
    end: new Date(row.scheduledAt.getTime() + durationOf(row) * MS_PER_MINUTE),
    travelToMin: row.travelTimeMin,
  };
}

export type TimeRefusal =
  // The new job and another one share some time.
  | { reason: 'OVERLAP'; with: Job }
  // The job before ends too late: its end plus the travel is after the start.
  | { reason: 'NOT_ENOUGH_TIME_AFTER_PREVIOUS'; with: Job; neededMin: number }
  // The new job ends too late for the job after it: its end plus the travel is after that job's start.
  | { reason: 'NOT_ENOUGH_TIME_BEFORE_NEXT'; with: Job; neededMin: number };

export type NewTime = Readonly<{
  start: Date;
  durationMin: number;
  // The travel to the new job (from the job before it). Not from a job that is not before it.
  travelToMin: number;
  // The travel to a job that has no `travelToMin` of its own: the travel estimate.
  defaultTravelMin: number;
}>;

// Why a new job can not take place at `start` among `jobs`, or null when it can. The first problem found,
// in the order of the agenda. Two jobs that touch (one ends when the other starts) and need no travel
// are fine; the travel is always counted.
export function checkNewTime(time: NewTime, jobs: readonly Job[]): TimeRefusal | null {
  const start = time.start.getTime();
  const end = start + time.durationMin * MS_PER_MINUTE;
  const sorted = [...jobs].sort((a, b) => a.start.getTime() - b.start.getTime());

  for (const job of sorted) {
    const jobStart = job.start.getTime();
    const jobEnd = job.end.getTime();
    if (jobEnd <= start) {
      const needed = time.travelToMin;
      if (jobEnd + needed * MS_PER_MINUTE > start) {
        return { reason: 'NOT_ENOUGH_TIME_AFTER_PREVIOUS', with: job, neededMin: needed };
      }
    } else if (jobStart >= end) {
      const needed = job.travelToMin ?? time.defaultTravelMin;
      if (end + needed * MS_PER_MINUTE > jobStart) {
        return { reason: 'NOT_ENOUGH_TIME_BEFORE_NEXT', with: job, neededMin: needed };
      }
    } else {
      return { reason: 'OVERLAP', with: job };
    }
  }
  return null;
}

// ---- The windows of a day ------------------------------------------------------------------------

// From `earliestStart` to `latestStart` (both included), a job of the asked duration can start at any
// minute.
export type Window = Readonly<{ earliestStart: Date; latestStart: Date }>;

export type FreeWindowsInput = Readonly<{
  date: string;
  hours: readonly Hours[];
  timeOffs: readonly TimeOffPeriod[];
  jobs: readonly Job[];
  durationMin: number;
  travelToMin: number;
  defaultTravelMin: number;
  now: Date;
}>;

type Range = { lo: number; hi: number };

// The starts that are possible on `date`: inside a working interval of the weekly hours (the whole job
// has to fit), not in a time off, not too close to another job, and at least 2 hours from now (the
// notice of a booking). Whole minutes, sorted, never touching or overlapping.
export function freeWindows(input: FreeWindowsInput): Window[] {
  const { date, durationMin, travelToMin, defaultTravelMin } = input;
  const duration = durationMin * MS_PER_MINUTE;
  const earliestAllowed = input.now.getTime() + MIN_NOTICE_MS;

  // Starts that are NOT possible, as open intervals (a start exactly on a boundary is possible).
  const forbidden: Range[] = [];
  for (const off of input.timeOffs) {
    forbidden.push({ lo: off.from.getTime() - duration, hi: off.to.getTime() });
  }
  for (const job of input.jobs) {
    const after = job.travelToMin ?? defaultTravelMin;
    forbidden.push({
      lo: job.start.getTime() - duration - after * MS_PER_MINUTE,
      hi: job.end.getTime() + travelToMin * MS_PER_MINUTE,
    });
  }
  forbidden.sort((a, b) => a.lo - b.lo);

  const windows: Window[] = [];
  for (const { startMinute, endMinute } of joinHours(input.hours)) {
    // The whole job has to fit in the working interval.
    let lo = Math.max(tunisToInstant(date, startMinute).getTime(), earliestAllowed);
    const last = tunisToInstant(date, endMinute).getTime() - duration;
    for (const gap of forbidden) {
      if (gap.hi <= lo) continue;
      if (gap.lo >= last) break;
      // The start can be at gap.lo (it is not forbidden), then the next possible one is gap.hi.
      if (gap.lo >= lo) push(windows, lo, gap.lo);
      lo = Math.max(lo, gap.hi);
    }
    push(windows, lo, last);
  }
  return windows;
}

// Whole minutes: the first start rounded up, the last rounded down. Drops what is empty.
function push(windows: Window[], lo: number, hi: number): void {
  const first = Math.ceil(lo / MS_PER_MINUTE) * MS_PER_MINUTE;
  const final = Math.floor(hi / MS_PER_MINUTE) * MS_PER_MINUTE;
  if (first <= final)
    windows.push({ earliestStart: new Date(first), latestStart: new Date(final) });
}

// Intervals of the weekly hours that touch or overlap are one working period: a job can run across the
// point where one ends and the next one starts. Sorted by start.
function joinHours(hours: readonly Hours[]): Hours[] {
  const sorted = [...hours].sort((a, b) => a.startMinute - b.startMinute);
  const out: Hours[] = [];
  for (const interval of sorted) {
    const previous = out.at(-1);
    if (previous && interval.startMinute <= previous.endMinute) {
      out[out.length - 1] = {
        startMinute: previous.startMinute,
        endMinute: Math.max(previous.endMinute, interval.endMinute),
      };
    } else {
      out.push({ ...interval });
    }
  }
  return out;
}
