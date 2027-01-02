import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/[id]/slots/route';

import { type FakePrisma, type FakeState, installFakePrisma } from '../helpers/availability-db';

// GET /api/providers/{id}/slots. No database: the queries are the fake of tests/helpers/availability-db.ts.
// The clock is fixed, so the "past" does not depend on the day the tests run. Tunisia is at UTC+1.
const prismaFake = vi.hoisted<FakePrisma>(() => ({
  weeklyAvailability: { findMany: vi.fn() },
  timeOff: { findMany: vi.fn() },
  booking: { findMany: vi.fn() },
  providerProfile: { findFirst: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaFake }));
// Expiry has its own tests (expire.test.ts).
vi.mock('@/lib/booking/expire', () => ({ expireRequests: vi.fn() }));

const state: FakeState = { weekly: [], timeOffs: [], bookings: [], listed: [] };
const NOW = '2026-12-20T12:00:00Z';
const MONDAY = '2026-12-21';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(NOW));
  state.weekly = [
    { providerId: 'p1', weekday: 1, startMinute: 540, endMinute: 645 }, // Monday 9:00 to 10:45
    { providerId: 'p1', weekday: 2, startMinute: 600, endMinute: 660 }, // Tuesday 10:00 to 11:00
    { providerId: 'p-nohours', weekday: 5, startMinute: 0, endMinute: 0 },
  ];
  state.timeOffs = [];
  state.bookings = [];
  state.listed = ['p1', 'p-nohours'];
  installFakePrisma(prismaFake, state);
});

afterEach(() => {
  vi.useRealTimers();
});

async function slots(id: string, query: string) {
  const response = await GET(new Request(`http://localhost/api/providers/${id}/slots${query}`), {
    params: Promise.resolve({ id }),
  });
  return { response, body: await response.json() };
}

describe('GET /api/providers/{id}/slots', () => {
  it('answers all the slots of the day, in UTC, with the time zone and a status', async () => {
    const { response, body } = await slots('p1', `?date=${MONDAY}`);
    expect(response.status).toBe(200);
    expect(body).toEqual({
      providerId: 'p1',
      date: MONDAY,
      timeZone: 'Africa/Tunis',
      slots: [
        { start: '2026-12-21T08:00:00.000Z', end: '2026-12-21T08:30:00.000Z', status: 'free' },
        { start: '2026-12-21T08:30:00.000Z', end: '2026-12-21T09:00:00.000Z', status: 'free' },
        { start: '2026-12-21T09:00:00.000Z', end: '2026-12-21T09:30:00.000Z', status: 'free' },
      ],
    });
  });

  it('is public (no token) and never cached', async () => {
    const { response } = await slots('p1', `?date=${MONDAY}`);
    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('drops the partial last part: 9:00 to 10:45 gives 3 slots of 30 minutes', async () => {
    expect((await slots('p1', `?date=${MONDAY}`)).body.slots).toHaveLength(3);
  });

  it('marks busy the slots of a time off and of a booking, and keeps the others free', async () => {
    state.timeOffs = [
      {
        providerId: 'p1',
        from: new Date('2026-12-21T08:10:00Z'),
        to: new Date('2026-12-21T08:20:00Z'),
      },
    ];
    state.bookings = [
      { providerId: 'p1', scheduledAt: new Date('2026-12-21T09:15:00Z'), status: 'PENDING' },
    ];
    const { body } = await slots('p1', `?date=${MONDAY}`);
    expect(body.slots).toEqual([
      { start: '2026-12-21T08:00:00.000Z', end: '2026-12-21T08:30:00.000Z', status: 'busy' },
      { start: '2026-12-21T08:30:00.000Z', end: '2026-12-21T09:00:00.000Z', status: 'free' },
      { start: '2026-12-21T09:00:00.000Z', end: '2026-12-21T09:30:00.000Z', status: 'busy' },
    ]);
  });

  it.each(['PENDING', 'ACCEPTED', 'IN_PROGRESS'])(
    'a %s booking makes its slot busy',
    async (status) => {
      state.bookings = [
        { providerId: 'p1', scheduledAt: new Date('2026-12-21T08:30:00Z'), status },
      ];
      const { body } = await slots('p1', `?date=${MONDAY}`);
      expect(body.slots.map((slot: { status: string }) => slot.status)).toEqual([
        'free',
        'busy',
        'free',
      ]);
    },
  );

  it('a cancelled booking does not remove a slot', async () => {
    state.bookings = [
      { providerId: 'p1', scheduledAt: new Date('2026-12-21T09:15:00Z'), status: 'CANCELLED' },
    ];
    const { body } = await slots('p1', `?date=${MONDAY}`);
    expect(body.slots.map((slot: { status: string }) => slot.status)).toEqual([
      'free',
      'free',
      'free',
    ]);
  });

  it('marks busy the slots that are in the past, and lists all the slots of a day in the past', async () => {
    vi.setSystemTime(new Date('2026-12-21T08:45:00Z'));
    const { body } = await slots('p1', `?date=${MONDAY}`);
    expect(body.slots).toEqual([
      { start: '2026-12-21T08:00:00.000Z', end: '2026-12-21T08:30:00.000Z', status: 'busy' },
      { start: '2026-12-21T08:30:00.000Z', end: '2026-12-21T09:00:00.000Z', status: 'busy' },
      { start: '2026-12-21T09:00:00.000Z', end: '2026-12-21T09:30:00.000Z', status: 'free' },
    ]);
    const past = await slots('p1', '?date=2026-12-14');
    expect(past.body.slots).toHaveLength(3);
    expect(past.body.slots.every((slot: { status: string }) => slot.status === 'busy')).toBe(true);
  });

  it('uses the hours of the weekday of the date', async () => {
    const { body } = await slots('p1', '?date=2026-12-22'); // Tuesday
    expect(body.slots).toEqual([
      { start: '2026-12-22T09:00:00.000Z', end: '2026-12-22T09:30:00.000Z', status: 'free' },
      { start: '2026-12-22T09:30:00.000Z', end: '2026-12-22T10:00:00.000Z', status: 'free' },
    ]);
  });

  it('answers an empty list, with 200, for a day without hours and for a provider without hours', async () => {
    const wednesday = await slots('p1', '?date=2026-12-23');
    expect(wednesday.response.status).toBe(200);
    expect(wednesday.body.slots).toEqual([]);
    expect((await slots('p-nohours', `?date=${MONDAY}`)).body.slots).toEqual([]);
  });

  it('only reads: it does not use any write', () => {
    const calls = Object.values(prismaFake).flatMap((model) => Object.keys(model));
    expect(calls.every((name) => name === 'findMany' || name === 'findFirst')).toBe(true);
  });
});

describe('GET /api/providers/{id}/slots: errors', () => {
  it.each([
    ['no date', ''],
    ['an empty date', '?date='],
    ['a date that is not a date', '?date=tomorrow'],
    ['a date with a time', '?date=2026-12-21T09:00:00Z'],
    ['a date in the wrong order', '?date=21-12-2026'],
    ['a month that does not exist', '?date=2026-13-01'],
    ['a day that does not exist', '?date=2026-02-30'],
  ])('answers 400 VALIDATION_ERROR for %s', async (_label, query) => {
    const { response, body } = await slots('p1', query);
    expect(response.status).toBe(400);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields).toHaveProperty('date');
    expect(prismaFake.weeklyAvailability.findMany).not.toHaveBeenCalled();
  });

  it('accepts 29 February of a leap year', async () => {
    expect((await slots('p1', '?date=2028-02-29')).response.status).toBe(200);
  });

  it('answers 404 NOT_FOUND for an unknown provider', async () => {
    const { response, body } = await slots('nope', `?date=${MONDAY}`);
    expect(response.status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
  });

  it('answers 404 for a provider that is not listed, the same as for an unknown one', async () => {
    state.listed = [];
    const unlisted = await slots('p1', `?date=${MONDAY}`);
    const unknown = await slots('nope', `?date=${MONDAY}`);
    expect(unlisted.response.status).toBe(404);
    expect(unlisted.body).toEqual(unknown.body);
    expect(prismaFake.weeklyAvailability.findMany).not.toHaveBeenCalled();
  });

  it('asks for a listed provider (approved, with a service)', async () => {
    await slots('p1', `?date=${MONDAY}`);
    expect(prismaFake.providerProfile.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'p1', status: 'APPROVED', services: { some: {} } },
      }),
    );
  });

  it('answers 404 for an id that is too long', async () => {
    expect((await slots('x'.repeat(65), `?date=${MONDAY}`)).response.status).toBe(404);
  });
});
