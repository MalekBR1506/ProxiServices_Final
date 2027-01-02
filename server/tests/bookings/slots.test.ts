import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  availableProviderIds,
  buildSlots,
  daySlots,
  freeSlots,
  getFreeSlots,
  isProviderAvailable,
  nextDate,
  tunisToInstant,
  weekdayOf,
} from '@/lib/booking/slots';

import { expiresAt } from '@/lib/booking/expire';
import { type FakePrisma, type FakeState, installFakePrisma } from '../helpers/availability-db';

// The slots logic (lib/booking/slots.ts). No database: the pure functions are called directly and the
// data functions run on the fake of tests/helpers/availability-db.ts. Tunisia is at UTC+1 all year, so
// 9:00 in Tunis is 08:00Z.
const prismaFake = vi.hoisted<FakePrisma>(() => ({
  weeklyAvailability: { findMany: vi.fn() },
  timeOff: { findMany: vi.fn() },
  booking: { findMany: vi.fn() },
  providerProfile: { findFirst: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaFake }));

// The expiry itself is tested in expire.test.ts. Here expireRequests is replaced by a version that works on
// the rows of the fake with the REAL rule (`expiresAt`), so the tests below prove that the slot functions
// call it, once, with the right filter, and that an expired request stops blocking.
const expireFake = vi.hoisted(() => vi.fn());
vi.mock('@/lib/booking/expire', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/booking/expire')>()),
  expireRequests: expireFake,
}));

function installFakeExpiry(state: FakeState): void {
  expireFake.mockReset().mockImplementation(async (where, now: Date) => {
    const ids: string[] =
      typeof where.providerId === 'string' ? [where.providerId] : where.providerId.in;
    for (const row of state.bookings) {
      const inRange =
        row.scheduledAt >= where.scheduledAt.gte && row.scheduledAt < where.scheduledAt.lt;
      if (!ids.includes(row.providerId) || !inRange || row.status !== 'PENDING') continue;
      if (row.createdAt && expiresAt(row.createdAt, row.scheduledAt) <= now) row.status = 'EXPIRED';
    }
  });
}

const MONDAY = '2026-12-21';
const iso = (slots: { start: Date; end: Date }[]) =>
  slots.map((slot) => `${slot.start.toISOString()}/${slot.end.toISOString()}`);
const z = (text: string) => new Date(text);
const BEFORE = z('2026-12-01T00:00:00Z');

describe('time in Tunis', () => {
  it('9:00 in Tunis is 08:00 UTC, not 09:00 UTC', () => {
    expect(tunisToInstant(MONDAY, 540).toISOString()).toBe('2026-12-21T08:00:00.000Z');
    expect(tunisToInstant('2026-07-15', 540).toISOString()).toBe('2026-07-15T08:00:00.000Z');
  });

  it('midnight in Tunis is 23:00 UTC the evening before, and minute 1440 is the next midnight', () => {
    expect(tunisToInstant(MONDAY, 0).toISOString()).toBe('2026-12-20T23:00:00.000Z');
    expect(tunisToInstant(MONDAY, 1440).toISOString()).toBe(
      tunisToInstant('2026-12-22', 0).toISOString(),
    );
  });

  it('weekday follows getDay: 0 is Sunday, 1 is Monday', () => {
    expect(weekdayOf('2026-12-20')).toBe(0);
    expect(weekdayOf(MONDAY)).toBe(1);
    expect(weekdayOf('2026-12-26')).toBe(6);
  });

  it('nextDate crosses the end of a month and of a year', () => {
    expect(nextDate('2026-12-31')).toBe('2027-01-01');
    expect(nextDate('2026-02-28')).toBe('2026-03-01');
    expect(nextDate('2028-02-28')).toBe('2028-02-29');
  });
});

describe('buildSlots', () => {
  it('cuts the hours into 30-minute slots', () => {
    const slots = buildSlots(MONDAY, [{ startMinute: 540, endMinute: 630 }]); // 9:00 to 10:30
    expect(iso(slots)).toEqual([
      '2026-12-21T08:00:00.000Z/2026-12-21T08:30:00.000Z',
      '2026-12-21T08:30:00.000Z/2026-12-21T09:00:00.000Z',
      '2026-12-21T09:00:00.000Z/2026-12-21T09:30:00.000Z',
    ]);
  });

  it('drops a last part shorter than 30 minutes', () => {
    const slots = buildSlots(MONDAY, [{ startMinute: 540, endMinute: 705 }]); // 9:00 to 11:45
    expect(slots).toHaveLength(5);
    expect(slots.at(-1)?.end.toISOString()).toBe('2026-12-21T10:30:00.000Z'); // ends at 11:30
  });

  it('keeps a start that is not on the half hour: 9:15 to 10:30 gives 9:15 and 9:45', () => {
    const slots = buildSlots(MONDAY, [{ startMinute: 555, endMinute: 630 }]);
    expect(slots.map((slot) => slot.start.toISOString())).toEqual([
      '2026-12-21T08:15:00.000Z',
      '2026-12-21T08:45:00.000Z',
    ]);
  });

  it('gives nothing for no hours, or for less than 30 minutes', () => {
    expect(buildSlots(MONDAY, [])).toEqual([]);
    expect(buildSlots(MONDAY, [{ startMinute: 540, endMinute: 569 }])).toEqual([]);
  });

  it('joins several intervals, sorted, with no slot twice', () => {
    const slots = buildSlots(MONDAY, [
      { startMinute: 840, endMinute: 900 },
      { startMinute: 540, endMinute: 600 },
      { startMinute: 540, endMinute: 570 },
    ]);
    expect(slots.map((slot) => slot.start.toISOString())).toEqual([
      '2026-12-21T08:00:00.000Z',
      '2026-12-21T08:30:00.000Z',
      '2026-12-21T13:00:00.000Z',
      '2026-12-21T13:30:00.000Z',
    ]);
  });

  it('a whole day, 0 to 1440, is 48 slots', () => {
    expect(buildSlots(MONDAY, [{ startMinute: 0, endMinute: 1440 }])).toHaveLength(48);
  });
});

describe('daySlots', () => {
  const hours = [{ startMinute: 540, endMinute: 660 }]; // 9:00 to 11:00: 4 slots, 08Z 08:30Z 09Z 09:30Z
  const base = { date: MONDAY, hours, timeOffs: [], bookedAt: [], now: BEFORE };
  const statuses = (slots: { start: Date; status: string }[]) =>
    slots.map((slot) => `${slot.start.toISOString().slice(11, 16)} ${slot.status}`);

  it('lists every slot of the day, all free when nothing takes them', () => {
    expect(statuses(daySlots(base))).toEqual([
      '08:00 free',
      '08:30 free',
      '09:00 free',
      '09:30 free',
    ]);
  });

  it('marks busy a slot with a booking, a time off, or in the past', () => {
    const result = daySlots({
      ...base,
      bookedAt: [z('2026-12-21T08:40:00Z')],
      timeOffs: [{ from: z('2026-12-21T09:10:00Z'), to: z('2026-12-21T09:40:00Z') }],
      now: z('2026-12-21T08:15:00Z'),
    });
    expect(statuses(result)).toEqual(['08:00 busy', '08:30 busy', '09:00 busy', '09:30 busy']);
  });

  it('keeps a slot free when only a booking of another slot is near', () => {
    const result = daySlots({ ...base, bookedAt: [z('2026-12-21T09:00:00Z')] });
    expect(statuses(result)).toEqual(['08:00 free', '08:30 free', '09:00 busy', '09:30 free']);
  });

  it('has the same free slots as freeSlots', () => {
    const input = { ...base, bookedAt: [z('2026-12-21T08:40:00Z')] };
    expect(daySlots(input).filter((slot) => slot.status === 'free').length).toBe(
      freeSlots(input).length,
    );
  });
});

describe('freeSlots', () => {
  const hours = [{ startMinute: 540, endMinute: 660 }]; // 9:00 to 11:00: 4 slots, 08Z 08:30Z 09Z 09:30Z
  const base = { date: MONDAY, hours, timeOffs: [], bookedAt: [], now: BEFORE };
  const starts = (slots: { start: Date }[]) =>
    slots.map((slot) => slot.start.toISOString().slice(11, 16));

  it('returns every slot when nothing takes them', () => {
    expect(starts(freeSlots(base))).toEqual(['08:00', '08:30', '09:00', '09:30']);
  });

  it('a time off removes the slots it overlaps, also partly', () => {
    const timeOffs = [{ from: z('2026-12-21T08:45:00Z'), to: z('2026-12-21T09:15:00Z') }];
    expect(starts(freeSlots({ ...base, timeOffs }))).toEqual(['08:00', '09:30']);
  });

  it('a time off that only touches a slot does not remove it', () => {
    const timeOffs = [{ from: z('2026-12-21T08:30:00Z'), to: z('2026-12-21T09:00:00Z') }];
    expect(starts(freeSlots({ ...base, timeOffs }))).toEqual(['08:00', '09:00', '09:30']);
  });

  it('a time off of several days removes the whole day', () => {
    const timeOffs = [{ from: z('2026-12-20T00:00:00Z'), to: z('2026-12-25T00:00:00Z') }];
    expect(freeSlots({ ...base, timeOffs })).toEqual([]);
  });

  it('a booking takes the slot that contains its time', () => {
    expect(starts(freeSlots({ ...base, bookedAt: [z('2026-12-21T08:45:00Z')] }))).toEqual([
      '08:00',
      '09:00',
      '09:30',
    ]);
  });

  it('a booking exactly at the start of a slot takes that slot, not the one before', () => {
    expect(starts(freeSlots({ ...base, bookedAt: [z('2026-12-21T09:00:00Z')] }))).toEqual([
      '08:00',
      '08:30',
      '09:30',
    ]);
  });

  it('removes the slots that started already, and keeps one that starts exactly now', () => {
    const now = z('2026-12-21T08:30:00Z');
    expect(starts(freeSlots({ ...base, now }))).toEqual(['08:30', '09:00', '09:30']);
    expect(starts(freeSlots({ ...base, now: z('2026-12-21T08:30:01Z') }))).toEqual([
      '09:00',
      '09:30',
    ]);
  });

  it('a day in the past has no slot', () => {
    expect(freeSlots({ ...base, now: z('2026-12-22T00:00:00Z') })).toEqual([]);
  });

  it('no hours means no slots', () => {
    expect(freeSlots({ ...base, hours: [] })).toEqual([]);
  });
});

describe('getFreeSlots: reads the weekly hours, the time off and the bookings', () => {
  const state: FakeState = { weekly: [], timeOffs: [], bookings: [], listed: [] };

  beforeEach(() => {
    state.weekly = [
      { providerId: 'p1', weekday: 1, startMinute: 540, endMinute: 660 }, // Monday 9:00 to 11:00
      { providerId: 'p1', weekday: 2, startMinute: 600, endMinute: 630 }, // Tuesday 10:00 to 10:30
      { providerId: 'p2', weekday: 1, startMinute: 0, endMinute: 1440 },
    ];
    state.timeOffs = [];
    state.bookings = [];
    state.listed = [];
    installFakePrisma(prismaFake, state);
    installFakeExpiry(state);
  });

  const startsOf = async (providerId = 'p1', date = MONDAY, now = BEFORE) =>
    (await getFreeSlots(providerId, date, now)).map((slot) =>
      slot.start.toISOString().slice(11, 16),
    );

  it('uses the hours of that weekday only', async () => {
    expect(await startsOf('p1', MONDAY)).toEqual(['08:00', '08:30', '09:00', '09:30']);
    expect(await startsOf('p1', '2026-12-22')).toEqual(['09:00']); // Tuesday
    expect(await startsOf('p1', '2026-12-23')).toEqual([]); // Wednesday: no hours
    expect(prismaFake.weeklyAvailability.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({ where: { providerId: 'p1', weekday: 3 } }),
    );
  });

  it('never uses the hours of another provider', async () => {
    expect(await startsOf('p3')).toEqual([]);
    expect(await startsOf('p2')).toHaveLength(48);
  });

  it.each(['PENDING', 'ACCEPTED', 'IN_PROGRESS'])('a %s booking takes the slot', async (status) => {
    state.bookings = [{ providerId: 'p1', scheduledAt: z('2026-12-21T08:45:00Z'), status }];
    expect(await startsOf()).toEqual(['08:00', '09:00', '09:30']);
  });

  it.each(['DECLINED', 'CANCELLED', 'COMPLETED'])('a %s booking frees the slot', async (status) => {
    state.bookings = [{ providerId: 'p1', scheduledAt: z('2026-12-21T08:45:00Z'), status }];
    expect(await startsOf()).toEqual(['08:00', '08:30', '09:00', '09:30']);
  });

  it('the booking of another provider takes nothing', async () => {
    state.bookings = [
      { providerId: 'p2', scheduledAt: z('2026-12-21T08:45:00Z'), status: 'PENDING' },
    ];
    expect(await startsOf()).toEqual(['08:00', '08:30', '09:00', '09:30']);
  });

  it('a booking on another day takes nothing', async () => {
    state.bookings = [
      { providerId: 'p1', scheduledAt: z('2026-12-28T08:45:00Z'), status: 'PENDING' },
    ];
    expect(await startsOf()).toEqual(['08:00', '08:30', '09:00', '09:30']);
  });

  it('a time off removes the slots', async () => {
    state.timeOffs = [
      { providerId: 'p1', from: z('2026-12-21T08:45:00Z'), to: z('2026-12-21T09:15:00Z') },
      { providerId: 'p2', from: z('2026-12-20T00:00:00Z'), to: z('2026-12-30T00:00:00Z') },
    ];
    expect(await startsOf()).toEqual(['08:00', '09:30']);
  });

  it('the day is the day in Tunis: a booking at 23:30Z belongs to the next day', async () => {
    // 2026-12-20 23:30Z is 00:30 on Monday in Tunis.
    state.weekly = [{ providerId: 'p1', weekday: 1, startMinute: 0, endMinute: 120 }];
    state.bookings = [
      { providerId: 'p1', scheduledAt: z('2026-12-20T23:30:00Z'), status: 'PENDING' },
    ];
    // The slot 00:30-01:00 in Tunis (23:30Z) is taken; the three others are free.
    expect(await startsOf('p1', MONDAY)).toEqual(['23:00', '00:00', '00:30']);
  });

  describe('expired requests', () => {
    const NOW = z('2026-12-20T00:00:00Z');
    const visit = z('2026-12-21T08:45:00Z');
    const all = ['08:00', '08:30', '09:00', '09:30'];

    it('an old PENDING request no longer blocks its slot', async () => {
      state.bookings = [
        {
          providerId: 'p1',
          scheduledAt: visit,
          status: 'PENDING',
          createdAt: z('2026-12-10T10:00:00Z'),
        },
      ];
      expect(await startsOf('p1', MONDAY, NOW)).toEqual(all);
    });

    it('a recent PENDING request still blocks its slot', async () => {
      state.bookings = [
        {
          providerId: 'p1',
          scheduledAt: visit,
          status: 'PENDING',
          createdAt: z('2026-12-19T12:00:00Z'),
        },
      ];
      expect(await startsOf('p1', MONDAY, NOW)).toEqual(['08:00', '09:00', '09:30']);
    });

    it('an ACCEPTED booking still blocks, however old', async () => {
      state.bookings = [
        {
          providerId: 'p1',
          scheduledAt: visit,
          status: 'ACCEPTED',
          createdAt: z('2026-12-10T10:00:00Z'),
        },
      ];
      expect(await startsOf('p1', MONDAY, NOW)).toEqual(['08:00', '09:00', '09:30']);
    });

    it('expires once, for the provider and the day in Tunis, with the moment asked', async () => {
      await startsOf('p1', MONDAY, NOW);
      expect(expireFake).toHaveBeenCalledTimes(1);
      expect(expireFake).toHaveBeenCalledWith(
        {
          providerId: 'p1',
          scheduledAt: { gte: z('2026-12-20T23:00:00Z'), lt: z('2026-12-21T23:00:00Z') },
        },
        NOW,
      );
    });
  });

  it('removes the slots in the past', async () => {
    expect(await startsOf('p1', MONDAY, z('2026-12-21T08:45:00Z'))).toEqual(['09:00', '09:30']);
  });
});

describe('availableProviderIds and isProviderAvailable', () => {
  const state: FakeState = { weekly: [], timeOffs: [], bookings: [], listed: [] };
  const NOW = BEFORE;
  // Monday 10:00 to 11:00 in Tunis.
  const start = z('2026-12-21T09:00:00Z');
  const end = z('2026-12-21T10:00:00Z');

  beforeEach(() => {
    state.weekly = [
      { providerId: 'a', weekday: 1, startMinute: 540, endMinute: 780 },
      { providerId: 'b', weekday: 1, startMinute: 540, endMinute: 780 },
      { providerId: 'c', weekday: 1, startMinute: 540, endMinute: 780 },
      { providerId: 'd', weekday: 1, startMinute: 660, endMinute: 780 }, // starts at 11:00: too late
      { providerId: 'e', weekday: 2, startMinute: 540, endMinute: 780 }, // another weekday
      { providerId: 'f', weekday: 1, startMinute: 540, endMinute: 630 }, // ends at 10:30: too early
    ];
    state.timeOffs = [
      { providerId: 'b', from: z('2026-12-21T09:30:00Z'), to: z('2026-12-21T12:00:00Z') },
    ];
    state.bookings = [
      { providerId: 'c', scheduledAt: z('2026-12-21T09:15:00Z'), status: 'ACCEPTED' },
    ];
    installFakePrisma(prismaFake, state);
    installFakeExpiry(state);
  });

  const ask = (ids: string[], from = start, to = end, now = NOW) =>
    availableProviderIds(ids, from, to, now);

  it('keeps the providers whose hours cover the period, with no time off and no booking', async () => {
    expect(await ask(['a', 'b', 'c', 'd', 'e', 'f', 'unknown'])).toEqual(['a']);
  });

  describe('expired requests', () => {
    const later = z('2026-12-20T00:00:00Z');

    it('an old PENDING request no longer blocks', async () => {
      state.bookings = [
        {
          providerId: 'a',
          scheduledAt: z('2026-12-21T09:15:00Z'),
          status: 'PENDING',
          createdAt: z('2026-12-10T10:00:00Z'),
        },
      ];
      expect(await ask(['a'], start, end, later)).toEqual(['a']);
    });

    it('a recent PENDING request still blocks', async () => {
      state.bookings = [
        {
          providerId: 'a',
          scheduledAt: z('2026-12-21T09:15:00Z'),
          status: 'PENDING',
          createdAt: z('2026-12-19T12:00:00Z'),
        },
      ];
      expect(await ask(['a'], start, end, later)).toEqual([]);
    });

    it('an ACCEPTED booking still blocks, however old', async () => {
      state.bookings = [
        {
          providerId: 'a',
          scheduledAt: z('2026-12-21T09:15:00Z'),
          status: 'ACCEPTED',
          createdAt: z('2026-12-10T10:00:00Z'),
        },
      ];
      expect(await ask(['a'], start, end, later)).toEqual([]);
    });

    it('expires once for all the providers, not once per provider', async () => {
      await ask(['a', 'b', 'c'], start, end, later);
      expect(expireFake).toHaveBeenCalledTimes(1);
      expect(expireFake).toHaveBeenCalledWith(
        { providerId: { in: ['a', 'b', 'c'] }, scheduledAt: { gte: start, lt: end } },
        later,
      );
    });
  });

  it('uses 3 queries for all the providers, not one per provider', async () => {
    await ask(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(prismaFake.weeklyAvailability.findMany).toHaveBeenCalledTimes(1);
    expect(prismaFake.timeOff.findMany).toHaveBeenCalledTimes(1);
    expect(prismaFake.booking.findMany).toHaveBeenCalledTimes(1);
  });

  it('answers in the order of the ids, without duplicates', async () => {
    state.weekly.push({ providerId: 'z', weekday: 1, startMinute: 540, endMinute: 780 });
    expect(await ask(['z', 'a', 'z', 'a'])).toEqual(['z', 'a']);
  });

  it.each(['DECLINED', 'CANCELLED', 'COMPLETED'])('a %s booking does not block', async (status) => {
    state.bookings = [{ providerId: 'a', scheduledAt: z('2026-12-21T09:15:00Z'), status }];
    expect(await ask(['a'])).toEqual(['a']);
  });

  it.each(['PENDING', 'ACCEPTED', 'IN_PROGRESS'])('a %s booking blocks', async (status) => {
    state.bookings = [{ providerId: 'a', scheduledAt: z('2026-12-21T09:15:00Z'), status }];
    expect(await ask(['a'])).toEqual([]);
  });

  it('a booking exactly at the end of the period does not block (the end is excluded)', async () => {
    state.bookings = [{ providerId: 'a', scheduledAt: end, status: 'PENDING' }];
    expect(await ask(['a'])).toEqual(['a']);
  });

  it('a time off that only touches the period does not block', async () => {
    state.timeOffs = [{ providerId: 'a', from: end, to: z('2026-12-21T12:00:00Z') }];
    expect(await ask(['a'])).toEqual(['a']);
  });

  it('refuses a period in the past', async () => {
    expect(await ask(['a'], start, end, z('2026-12-21T09:00:01Z'))).toEqual([]);
    expect(await ask(['a'], start, end, start)).toEqual(['a']);
  });

  it('refuses a period that is empty or reversed, and does not query', async () => {
    expect(await ask(['a'], end, start)).toEqual([]);
    expect(await ask(['a'], start, start)).toEqual([]);
    expect(prismaFake.weeklyAvailability.findMany).not.toHaveBeenCalled();
  });

  it('refuses a period over two days, except when it ends exactly at midnight', async () => {
    state.weekly = [{ providerId: 'a', weekday: 1, startMinute: 0, endMinute: 1440 }];
    expect(await ask(['a'], z('2026-12-21T21:30:00Z'), z('2026-12-21T23:30:00Z'))).toEqual([]);
    expect(await ask(['a'], z('2026-12-21T21:00:00Z'), z('2026-12-21T23:00:00Z'))).toEqual(['a']);
  });

  it('answers [] for no id, without a query', async () => {
    expect(await ask([])).toEqual([]);
    expect(prismaFake.weeklyAvailability.findMany).not.toHaveBeenCalled();
  });

  it('reads the hours in Tunis time: 10:00 UTC is 11:00 in Tunis, outside a 9:00-10:30 day', async () => {
    expect(await ask(['f'], z('2026-12-21T10:00:00Z'), z('2026-12-21T11:00:00Z'))).toEqual([]);
    expect(await ask(['f'], z('2026-12-21T08:00:00Z'), z('2026-12-21T09:00:00Z'))).toEqual(['f']);
  });

  it('isProviderAvailable answers true or false for one provider', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    const solo = (id: string) => isProviderAvailable(id, start, end);
    expect(await solo('a')).toBe(true);
    expect(await solo('b')).toBe(false);
    expect(await solo('c')).toBe(false);
    expect(await solo('unknown')).toBe(false);
    vi.useRealTimers();
  });
});
