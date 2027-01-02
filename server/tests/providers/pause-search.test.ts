import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { PAUSED_UNTIL_BACK } from '@/lib/providers/pause';

import { createProvider, fakeFindMany, resetFixtures } from '../helpers/providers';

// GET /api/providers skips the providers "En pause". No database: findMany is the fake of
// tests/helpers/providers.ts, which applies the `where` of the search (with the pause) to in-memory
// providers. The list, the map markers and the ranking all come from this one search.
const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

const NOW = new Date('2026-12-22T10:00:00.000Z');

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  resetFixtures();
  findMany.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

async function searchIds(query = '') {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  const body = (await response.json()) as { items: { id: string }[]; total: number };
  return { ids: body.items.map((item) => item.id).sort(), total: body.total };
}

describe('GET /api/providers and the pause', () => {
  it('does not list a paused provider, with an end date or "until I come back"', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'available' }),
        createProvider({ id: 'paused', pausedUntil: new Date('2026-12-25T00:00:00.000Z') }),
        createProvider({ id: 'until-back', pausedUntil: PAUSED_UNTIL_BACK }),
      ]),
    );

    expect(await searchIds()).toEqual({ ids: ['available'], total: 1 });
  });

  it('lists the provider again once the end date has passed', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'back', pausedUntil: new Date('2026-12-22T09:59:59.000Z') }),
        createProvider({ id: 'ends-now', pausedUntil: NOW }),
      ]),
    );

    expect(await searchIds()).toEqual({ ids: ['back', 'ends-now'], total: 2 });
  });

  it('skips a paused provider with the other filters too (category, position)', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'near', categories: ['plumbing'], lat: 36.81, lng: 10.18 }),
        createProvider({
          id: 'near-paused',
          categories: ['plumbing'],
          lat: 36.81,
          lng: 10.18,
          pausedUntil: PAUSED_UNTIL_BACK,
        }),
      ]),
    );

    expect(await searchIds('?category=plumbing&lat=36.8065&lng=10.1815&sort=distance')).toEqual({
      ids: ['near'],
      total: 1,
    });
  });
});
