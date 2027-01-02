import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/[id]/free-times/route';
import { freeTimesQuerySchema } from '@/lib/validation/free-times';

// GET /api/providers/{id}/free-times: the query, the 404 and the shape of the answer. The reading of the
// agenda is replaced (it is tested with the database in tests/integration/bookings/free-times.test.ts).
const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  getFreeTimes: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findFirst: mocks.findFirst } } }));
vi.mock('@/lib/booking/free-times', () => ({ getFreeTimes: mocks.getFreeTimes }));

const DATE = '2027-01-11';

beforeEach(() => {
  mocks.findFirst.mockReset().mockResolvedValue({ id: 'p1' });
  mocks.getFreeTimes.mockReset().mockResolvedValue({
    providerId: 'p1',
    date: DATE,
    durationMin: 60,
    travelToMin: 20,
    travelFallback: true,
    windows: [
      {
        earliestStart: new Date('2027-01-11T08:00:00Z'),
        latestStart: new Date('2027-01-11T09:40:00Z'),
      },
    ],
  });
});

async function freeTimes(id: string, query: string) {
  const response = await GET(
    new Request(`http://localhost/api/providers/${id}/free-times${query}`),
    { params: Promise.resolve({ id }) },
  );
  return { response, body: await response.json() };
}

describe('GET /api/providers/{id}/free-times', () => {
  it('answers the windows in UTC, with the time zone, the duration and the travel', async () => {
    const { response, body } = await freeTimes('p1', `?date=${DATE}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual({
      providerId: 'p1',
      date: DATE,
      timeZone: 'Africa/Tunis',
      durationMin: 60,
      travelToMin: 20,
      travelFallback: true,
      windows: [
        { earliestStart: '2027-01-11T08:00:00.000Z', latestStart: '2027-01-11T09:40:00.000Z' },
      ],
    });
  });

  it('passes the duration and the place of the job', async () => {
    await freeTimes('p1', `?date=${DATE}&durationMin=90&latitude=36.8&longitude=10.18`);
    expect(mocks.getFreeTimes).toHaveBeenCalledWith('p1', DATE, {
      durationMin: 90,
      place: { latitude: 36.8, longitude: 10.18 },
    });
  });

  it('has no place without latitude and longitude', async () => {
    await freeTimes('p1', `?date=${DATE}`);
    expect(mocks.getFreeTimes).toHaveBeenCalledWith('p1', DATE, {
      durationMin: undefined,
      place: null,
    });
  });

  it('answers 404 for a provider that is not listed, like the other public routes', async () => {
    mocks.findFirst.mockResolvedValue(null);
    const { response, body } = await freeTimes('nope', `?date=${DATE}`);
    expect(response.status).toBe(404);
    expect(body.error.code).toBe('NOT_FOUND');
    expect(mocks.getFreeTimes).not.toHaveBeenCalled();
  });

  it('answers 404 when the provider disappeared while the agenda was read', async () => {
    mocks.getFreeTimes.mockResolvedValue(null);
    expect((await freeTimes('p1', `?date=${DATE}`)).response.status).toBe(404);
  });

  it.each([
    ['no date', ''],
    ['a date that does not exist', '?date=2027-02-30'],
    ['a duration of 0', `?date=${DATE}&durationMin=0`],
    ['a duration that is not whole', `?date=${DATE}&durationMin=1.5`],
    ['a duration over a day', `?date=${DATE}&durationMin=1441`],
    ['a latitude without a longitude', `?date=${DATE}&latitude=36.8`],
    ['a latitude out of range', `?date=${DATE}&latitude=91&longitude=10`],
    ['a longitude that is not a number', `?date=${DATE}&latitude=36&longitude=abc`],
  ])('answers 400 for %s', async (_name, query) => {
    const { response, body } = await freeTimes('p1', query);
    expect(response.status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(mocks.getFreeTimes).not.toHaveBeenCalled();
  });
});

describe('freeTimesQuerySchema', () => {
  it('turns the numbers of the query into numbers', () => {
    expect(
      freeTimesQuerySchema.parse({
        date: DATE,
        durationMin: '45',
        latitude: '36.8065',
        longitude: '10.1815',
      }),
    ).toEqual({ date: DATE, durationMin: 45, latitude: 36.8065, longitude: 10.1815 });
  });
});
