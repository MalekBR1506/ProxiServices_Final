import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FALLBACK_TRAVEL_MINUTES,
  ROUTING_TIMEOUT_MS,
  travelTime,
  type TravelPoint,
} from '@/lib/geo/travel-time';

// No network: `fetch` is replaced and the key is a fake value.
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const FAKE_KEY = 'fake-key-for-tests';
// Two generic points of Tunis.
const centre: TravelPoint = { latitude: 36.8065, longitude: 10.1815 };
const lagoon: TravelPoint = { latitude: 36.83, longitude: 10.24 };

const answer = (body: unknown, status = 200) =>
  Promise.resolve({ ok: status < 400, status, json: async () => body });
const route = (seconds: unknown) => ({ routes: [{ summary: { travelTimeInSeconds: seconds } }] });
const calledUrl = (): URL => new URL(String(fetchMock.mock.calls[0][0]));

beforeEach(() => {
  vi.stubEnv('TOMTOM_API_KEY', FAKE_KEY);
  fetchMock.mockImplementation(() => answer(route(600)));
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllEnvs();
});

describe('travelTime', () => {
  it('returns the minutes of the first route, rounded up', async () => {
    fetchMock.mockImplementation(() => answer(route(601)));
    expect(await travelTime(centre, lagoon)).toEqual({ minutes: 11, fallback: false });
  });

  it('is at least one minute', async () => {
    fetchMock.mockImplementation(() => answer(route(0)));
    expect(await travelTime(centre, centre)).toEqual({ minutes: 1, fallback: false });
  });

  it('asks TomTom for a car route between the two places, with the key and the traffic', async () => {
    await travelTime(centre, lagoon);
    const url = calledUrl();
    expect(url.hostname).toBe('api.tomtom.com');
    expect(url.pathname).toBe(
      '/routing/1/calculateRoute/36.806500,10.181500:36.830000,10.240000/json',
    );
    expect(url.searchParams.get('travelMode')).toBe('car');
    expect(url.searchParams.get('traffic')).toBe('true');
    expect(url.searchParams.get('key')).toBe(FAKE_KEY);
    expect(url.searchParams.has('departAt')).toBe(false);
  });

  it('sends the departure time when it is given', async () => {
    await travelTime(centre, lagoon, new Date('2027-01-05T08:30:00.000Z'));
    expect(calledUrl().searchParams.get('departAt')).toBe('2027-01-05T08:30:00.000Z');
  });

  it('ignores a departure time that is not a date', async () => {
    await travelTime(centre, lagoon, new Date('not a date'));
    expect(calledUrl().searchParams.has('departAt')).toBe(false);
  });

  it('times out after 3 seconds', async () => {
    const spy = vi.spyOn(AbortSignal, 'timeout');
    await travelTime(centre, lagoon);
    expect(spy).toHaveBeenCalledWith(ROUTING_TIMEOUT_MS);
    expect(ROUTING_TIMEOUT_MS).toBe(3000);
    spy.mockRestore();
  });
});

describe('the 20 minutes fallback', () => {
  const fallback = { minutes: FALLBACK_TRAVEL_MINUTES, fallback: true };

  it('is 20 minutes', () => {
    expect(FALLBACK_TRAVEL_MINUTES).toBe(20);
  });

  it('is used without a key, and TomTom is not called', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '  ');
    expect(await travelTime(centre, lagoon)).toEqual(fallback);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is used when a place is not a position', async () => {
    expect(await travelTime({ latitude: Number.NaN, longitude: 10 }, lagoon)).toEqual(fallback);
    expect(await travelTime(centre, { latitude: 120, longitude: 10 })).toEqual(fallback);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is used when TomTom answers an error (no route, key refused, over the limit)', async () => {
    for (const status of [400, 403, 429, 500]) {
      fetchMock.mockImplementationOnce(() => answer({}, status));
      expect(await travelTime(centre, lagoon)).toEqual(fallback);
    }
  });

  it('is used when the network fails or the request times out', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error('network down')));
    expect(await travelTime(centre, lagoon)).toEqual(fallback);
    fetchMock.mockImplementationOnce(() =>
      Promise.reject(new DOMException('The operation timed out', 'TimeoutError')),
    );
    expect(await travelTime(centre, lagoon)).toEqual(fallback);
  });

  it('is used when the answer is not JSON', async () => {
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token');
        },
      }),
    );
    expect(await travelTime(centre, lagoon)).toEqual(fallback);
  });

  it.each([
    ['no routes', { routes: [] }],
    ['no summary', { routes: [{}] }],
    ['a duration that is not a number', route('600')],
    ['a negative duration', route(-5)],
    ['something else than an object', 'oops'],
  ])('is used when the answer has %s', async (_name, body) => {
    fetchMock.mockImplementationOnce(() => answer(body));
    expect(await travelTime(centre, lagoon)).toEqual(fallback);
  });

  it('never puts the key in what it returns', async () => {
    fetchMock.mockImplementationOnce(() => Promise.reject(new Error(`failed ${FAKE_KEY}`)));
    expect(JSON.stringify(await travelTime(centre, lagoon))).not.toContain(FAKE_KEY);
  });
});
