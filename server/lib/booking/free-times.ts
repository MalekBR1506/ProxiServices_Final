import { FALLBACK_TRAVEL_MINUTES, travelTime, type TravelPoint } from '@/lib/geo/travel-time';
import { prisma } from '@/lib/prisma';

import { BLOCKING_STATUSES } from './create';
import {
  checkNewTime,
  DEFAULT_JOB_MINUTES,
  freeWindows,
  jobOf,
  type TimeRefusal,
  type Window,
} from './free-time';
import { tunisToInstant, weekdayOf } from './slots';

// The data part of the free times of a provider (docs/api-contract.md, "Free times of a provider"): it
// reads the weekly hours, the time off and the jobs of the agenda, and gives them to the pure functions
// of free-time.ts. Read only.

const MS_PER_MINUTE = 60_000;
const DAY_MS = 24 * 60 * 60 * 1000;
const MINUTES_PER_DAY = 1440;

export type Place = TravelPoint;

// How long the provider needs to get to `place`, from the point of their profile. TomTom when both
// points are known, else the fixed 20 minutes. A booking has no point yet (only an address), so the
// travel between two jobs is the `travelTimeMin` of the job that follows, or this estimate.
export type TravelEstimate = Readonly<{ minutes: number; fallback: boolean }>;

export async function estimateTravelTo(
  provider: { latitude: number | null; longitude: number | null },
  place: Place | null,
  departAt?: Date,
): Promise<TravelEstimate> {
  if (place === null || provider.latitude === null || provider.longitude === null) {
    return { minutes: FALLBACK_TRAVEL_MINUTES, fallback: true };
  }
  return travelTime(
    { latitude: provider.latitude, longitude: provider.longitude },
    place,
    departAt,
  );
}

export type FreeTimes = Readonly<{
  providerId: string;
  date: string;
  durationMin: number;
  travelToMin: number;
  travelFallback: boolean;
  windows: Window[];
}>;

// What the agenda of a provider holds around a day: the jobs of the day before, the day and the day
// after (a late job the evening before still needs its travel).
async function readAgenda(providerId: string, from: Date, to: Date) {
  const [provider, jobs] = await Promise.all([
    prisma.providerProfile.findUnique({
      where: { id: providerId },
      select: { id: true, latitude: true, longitude: true },
    }),
    prisma.booking.findMany({
      where: {
        providerId,
        status: { in: [...BLOCKING_STATUSES] },
        scheduledAt: {
          gte: new Date(from.getTime() - DAY_MS),
          lt: new Date(to.getTime() + DAY_MS),
        },
      },
      select: {
        scheduledAt: true,
        estimatedDurationMin: true,
        travelTimeMin: true,
        service: { select: { durationMin: true } },
      },
    }),
  ]);
  return { provider, jobs: jobs.map(jobOf) };
}

// The times of `date` (YYYY-MM-DD, the day in Tunis) at which a job of `durationMin` can start. null when
// the provider does not exist. `place` is where the job is: without it, the travel is the fixed 20 minutes.
export async function getFreeTimes(
  providerId: string,
  date: string,
  options: { durationMin?: number; place?: Place | null; now?: Date } = {},
): Promise<FreeTimes | null> {
  const durationMin = options.durationMin ?? DEFAULT_JOB_MINUTES;
  const now = options.now ?? new Date();
  const dayStart = tunisToInstant(date, 0);
  const dayEnd = tunisToInstant(date, MINUTES_PER_DAY);

  const [agenda, hours, timeOffs] = await Promise.all([
    readAgenda(providerId, dayStart, dayEnd),
    prisma.weeklyAvailability.findMany({
      where: { providerId, weekday: weekdayOf(date) },
      select: { startMinute: true, endMinute: true },
    }),
    prisma.timeOff.findMany({
      where: { providerId, from: { lt: dayEnd }, to: { gt: dayStart } },
      select: { from: true, to: true },
    }),
  ]);
  if (agenda.provider === null) return null;

  const travel = await estimateTravelTo(agenda.provider, options.place ?? null, dayStart);
  return {
    providerId,
    date,
    durationMin,
    travelToMin: travel.minutes,
    travelFallback: travel.fallback,
    windows: freeWindows({
      date,
      hours,
      timeOffs,
      jobs: agenda.jobs,
      durationMin,
      travelToMin: travel.minutes,
      defaultTravelMin: FALLBACK_TRAVEL_MINUTES,
      now,
    }),
  };
}

export type CheckResult =
  | { kind: 'free'; travelToMin: number }
  | { kind: 'busy'; refusal: TimeRefusal }
  | { kind: 'provider-not-found' };

// Can a job of `durationMin` start at `start` among the jobs of the provider? The check of the booking
// before and after it (M41): the end of the job before plus the travel must be before `start`, and the
// end of this job plus the travel must be before the next one. It does not look at the weekly hours or
// the time off (that is the free times above) and is not called by POST /api/bookings yet.
export async function checkProviderFree(
  providerId: string,
  start: Date,
  options: { durationMin?: number; place?: Place | null } = {},
): Promise<CheckResult> {
  const durationMin = options.durationMin ?? DEFAULT_JOB_MINUTES;
  const agenda = await readAgenda(
    providerId,
    start,
    new Date(start.getTime() + durationMin * MS_PER_MINUTE),
  );
  if (agenda.provider === null) return { kind: 'provider-not-found' };

  const travel = await estimateTravelTo(agenda.provider, options.place ?? null, start);
  const refusal = checkNewTime(
    { start, durationMin, travelToMin: travel.minutes, defaultTravelMin: FALLBACK_TRAVEL_MINUTES },
    agenda.jobs,
  );
  return refusal === null
    ? { kind: 'free', travelToMin: travel.minutes }
    : { kind: 'busy', refusal };
}
