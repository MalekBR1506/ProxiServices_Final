import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as freeTimesRoute } from '@/app/api/providers/[id]/free-times/route';
import { checkProviderFree, getFreeTimes } from '@/lib/booking/free-times';
import { tunisToInstant } from '@/lib/booking/slots';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The free times of a provider against the real test database: the weekly hours, the time off and the
// jobs of the agenda (with their duration and travel time), and the check of a new time. Monday
// 2027-01-11, Tunis time (UTC+1); the clock is far before, so the 2-hour notice never cuts anything.

beforeEach(resetDb);
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
afterAll(disconnectDb);

const DATE = '2027-01-11';
const at = (hour: number, minute = 0) => tunisToInstant(DATE, hour * 60 + minute);
const NOW = new Date('2027-01-01T00:00:00Z');
const iso = (from: Date, to: Date) => ({
  earliestStart: from.toISOString(),
  latestStart: to.toISOString(),
});

async function world(options: { hours?: [number, number][]; base?: [number, number] } = {}) {
  const { user: providerUser } = await createUser({ role: 'PROVIDER' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
      latitude: options.base?.[0] ?? null,
      longitude: options.base?.[1] ?? null,
    },
  });
  const category = await prisma.category.create({
    data: {
      slug: 'plomberie',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'droplet',
    },
  });
  const service = await prisma.service.create({
    data: {
      providerId: profile.id,
      categoryId: category.id,
      title: 'Fuite',
      description: 'Réparation.',
      durationMin: 90,
    },
  });
  for (const [start, end] of options.hours ?? [[9, 18]]) {
    await prisma.weeklyAvailability.create({
      data: { providerId: profile.id, weekday: 1, startMinute: start * 60, endMinute: end * 60 },
    });
  }
  const { user: client } = await createUser();
  const book = (
    start: Date,
    extra: Partial<{
      estimatedDurationMin: number;
      travelTimeMin: number;
      status: 'PENDING' | 'ACCEPTED' | 'IN_PROGRESS' | 'CANCELLED' | 'DECLINED' | 'COMPLETED';
      serviceId: string;
    }> = {},
  ) =>
    prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: profile.id,
        scheduledAt: start,
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite.',
        status: 'ACCEPTED',
        ...extra,
      },
    });
  return { profile, service, book };
}

describe('getFreeTimes', () => {
  it('is the whole day when the agenda is empty', async () => {
    const w = await world();
    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });
    expect(times).toMatchObject({ durationMin: 60, travelToMin: 20, travelFallback: true });
    expect(times?.windows.map((x) => [x.earliestStart, x.latestStart])).toEqual([[at(9), at(17)]]);
  });

  it('leaves the duration and the travel around a booking, with any minute as a start', async () => {
    const w = await world();
    // 12:00 for 60 minutes (own estimate), travel to it 30.
    await w.book(at(12), { estimatedDurationMin: 60, travelTimeMin: 30 });

    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });

    // Before it: the new job (60) must end by 11:30 -> start up to 10:30. After it: 13:00 + 20 = 13:20.
    expect(times?.windows.map((x) => [x.earliestStart, x.latestStart])).toEqual([
      [at(9), at(10, 30)],
      [at(13, 20), at(17)],
    ]);
  });

  it('uses the usual duration of the service when the booking has no estimate', async () => {
    const w = await world();
    await w.book(at(12), { serviceId: w.service.id }); // 90 minutes from the service

    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });

    expect(times?.windows[1]?.earliestStart).toEqual(at(13, 50)); // 13:30 + 20
  });

  it('counts one hour for a booking with no duration at all', async () => {
    const w = await world();
    await w.book(at(12));
    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });
    expect(times?.windows[1]?.earliestStart).toEqual(at(13, 20));
  });

  it('ignores the bookings that are over (cancelled, declined, completed)', async () => {
    const w = await world();
    for (const status of ['CANCELLED', 'DECLINED', 'COMPLETED'] as const) {
      await w.book(at(12), { status });
    }
    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });
    expect(times?.windows).toHaveLength(1);
  });

  it('counts a booking of the evening before that runs into the morning', async () => {
    const w = await world();
    const evening = tunisToInstant('2027-01-10', 23 * 60 + 30);
    await w.book(evening, { estimatedDurationMin: 600 }); // until 9:30 the next day

    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });

    expect(times?.windows[0]?.earliestStart).toEqual(at(9, 50));
  });

  it('is empty on a day without weekly hours, and cut by a time off', async () => {
    const w = await world();
    expect((await getFreeTimes(w.profile.id, '2027-01-12', { now: NOW }))?.windows).toEqual([]);

    await prisma.timeOff.create({
      data: { providerId: w.profile.id, from: at(12), to: at(14) },
    });
    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });
    expect(times?.windows.map((x) => [x.earliestStart, x.latestStart])).toEqual([
      [at(9), at(11)],
      [at(14), at(17)],
    ]);
  });

  it('is null for a provider that does not exist', async () => {
    expect(await getFreeTimes('nope', DATE, { now: NOW })).toBeNull();
  });

  it('asks TomTom for the travel when the job and the provider have a place', async () => {
    const w = await world({ base: [36.8, 10.18] });
    vi.stubEnv('TOMTOM_API_KEY', 'test-key');
    const fetchFake = vi.fn(async () =>
      Response.json({ routes: [{ summary: { travelTimeInSeconds: 35 * 60 } }] }),
    );
    vi.stubGlobal('fetch', fetchFake);

    const times = await getFreeTimes(w.profile.id, DATE, {
      now: NOW,
      place: { latitude: 36.85, longitude: 10.2 },
    });

    expect(fetchFake).toHaveBeenCalledTimes(1);
    expect(times).toMatchObject({ travelToMin: 35, travelFallback: false });
  });

  it('falls back to 20 minutes when TomTom fails, and when there is no place', async () => {
    const w = await world({ base: [36.8, 10.18] });
    vi.stubEnv('TOMTOM_API_KEY', 'test-key');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({}, { status: 500 })),
    );
    const failed = await getFreeTimes(w.profile.id, DATE, {
      now: NOW,
      place: { latitude: 36.85, longitude: 10.2 },
    });
    expect(failed).toMatchObject({ travelToMin: 20, travelFallback: true });

    const fetchNever = vi.fn();
    vi.stubGlobal('fetch', fetchNever);
    const noPlace = await getFreeTimes(w.profile.id, DATE, { now: NOW });
    expect(noPlace).toMatchObject({ travelToMin: 20, travelFallback: true });
    expect(fetchNever).not.toHaveBeenCalled();
  });
});

describe('checkProviderFree', () => {
  it('is free in an empty agenda', async () => {
    const w = await world();
    expect(await checkProviderFree(w.profile.id, at(10))).toEqual({
      kind: 'free',
      travelToMin: 20,
    });
  });

  it('checks the booking before and the booking after', async () => {
    const w = await world();
    await w.book(at(9), { estimatedDurationMin: 60 });
    await w.book(at(13), { estimatedDurationMin: 60, travelTimeMin: 40 });

    // After the first: 10:00 + 20. Before the second: the new job (60) must end by 12:20.
    expect((await checkProviderFree(w.profile.id, at(10, 20))).kind).toBe('free');
    const early = await checkProviderFree(w.profile.id, at(10, 19));
    expect(early).toMatchObject({
      kind: 'busy',
      refusal: { reason: 'NOT_ENOUGH_TIME_AFTER_PREVIOUS', neededMin: 20 },
    });
    expect((await checkProviderFree(w.profile.id, at(11, 20))).kind).toBe('free');
    const late = await checkProviderFree(w.profile.id, at(11, 21));
    expect(late).toMatchObject({
      kind: 'busy',
      refusal: { reason: 'NOT_ENOUGH_TIME_BEFORE_NEXT', neededMin: 40 },
    });
  });

  it('refuses an overlap and takes the duration asked', async () => {
    const w = await world();
    await w.book(at(11), { estimatedDurationMin: 60 });
    expect(await checkProviderFree(w.profile.id, at(10, 30))).toMatchObject({
      kind: 'busy',
      refusal: { reason: 'OVERLAP' },
    });
    expect((await checkProviderFree(w.profile.id, at(9), { durationMin: 60 })).kind).toBe('free');
    expect((await checkProviderFree(w.profile.id, at(9), { durationMin: 101 })).kind).toBe('busy');
  });

  it('agrees with the windows of getFreeTimes', async () => {
    const w = await world();
    await w.book(at(12), { estimatedDurationMin: 60, travelTimeMin: 30 });
    const times = await getFreeTimes(w.profile.id, DATE, { now: NOW });
    for (const window of times?.windows ?? []) {
      expect((await checkProviderFree(w.profile.id, window.earliestStart)).kind).toBe('free');
      expect((await checkProviderFree(w.profile.id, window.latestStart)).kind).toBe('free');
    }
    const justAfter = new Date(times!.windows[0]!.latestStart.getTime() + 60_000);
    expect((await checkProviderFree(w.profile.id, justAfter)).kind).toBe('busy');
  });

  it('says so for a provider that does not exist', async () => {
    expect(await checkProviderFree('nope', at(10))).toEqual({ kind: 'provider-not-found' });
  });
});

describe('GET /api/providers/{id}/free-times', () => {
  const call = (id: string, query: string) =>
    freeTimesRoute(new Request(`http://localhost/api/providers/${id}/free-times${query}`), {
      params: Promise.resolve({ id }),
    });

  it('is public and gives the windows of a listed provider', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    try {
      const w = await world();
      await w.book(at(12), { estimatedDurationMin: 60 });

      const response = await call(w.profile.id, `?date=${DATE}&durationMin=60`);

      expect(response.status).toBe(200);
      const body = await response.json();
      expect(body.windows).toEqual([iso(at(9), at(10, 40)), iso(at(13, 20), at(17))]);
      expect(body).toMatchObject({ timeZone: 'Africa/Tunis', durationMin: 60, travelToMin: 20 });
    } finally {
      vi.useRealTimers();
    }
  });

  it('answers 404 for a provider that is suspended or unknown', async () => {
    const w = await world();
    await prisma.providerProfile.update({
      where: { id: w.profile.id },
      data: { status: 'SUSPENDED' },
    });
    expect((await call(w.profile.id, `?date=${DATE}`)).status).toBe(404);
    expect((await call('nope', `?date=${DATE}`)).status).toBe(404);
  });
});
