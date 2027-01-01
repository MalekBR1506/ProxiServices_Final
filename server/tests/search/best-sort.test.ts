import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { MIN_REVIEWS_FOR_PRIOR, platformPrior, SORTS, sortProviders } from '@/lib/search/sort';

import { createProvider, fakeFindMany, resetFixtures } from '../helpers/providers';

// GET /api/providers?sort=best (M16): the smart ranking. No database (findMany is a fake).
const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/badges/batch', () => ({ providerBadgesFor: async () => new Map() }));
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

async function search(query: string) {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  return { status: response.status, body: await response.json() };
}
type Item = { id: string; reasons?: string[]; distanceKm?: number };
const ids = (body: { items: Item[] }) => body.items.map((item) => item.id);

// The point of the search, and providers at about 1 km, 5 km and 20 km from it.
const POINT = 'lat=36.8&lng=10.18';
const near = { lat: 36.805, lng: 10.18 };
const middle = { lat: 36.845, lng: 10.18 };
const far = { lat: 36.98, lng: 10.18 };

beforeEach(() => {
  resetFixtures();
  findMany.mockReset();
});

describe('sort=best', () => {
  it('is one of the sorts', () => {
    expect(SORTS).toContain('best');
  });

  it('puts a close provider with a good rating before a far one with the same rating', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'far', rating: 4.5, ratingCount: 20, ...far }),
        createProvider({ id: 'near', rating: 4.5, ratingCount: 20, ...near }),
      ]),
    );

    const { status, body } = await search(`?${POINT}&radius=30&sort=best`);

    expect(status).toBe(200);
    expect(ids(body)).toEqual(['near', 'far']);
  });

  it('does not let one 5-star review beat forty reviews at 4.8', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'one-review', rating: 5, ratingCount: 1 }),
        createProvider({ id: 'forty', rating: 4.8, ratingCount: 40 }),
      ]),
    );

    expect(ids((await search('?sort=best')).body)).toEqual(['forty', 'one-review']);
  });

  it('works without a position, and gives the reasons of each provider', async () => {
    findMany.mockImplementation(
      fakeFindMany([createProvider({ id: 'a', rating: 4.8, ratingCount: 10 })]),
    );

    const { status, body } = await search('?sort=best');

    expect(status).toBe(200);
    expect(body.items[0].reasons).toEqual(['top_rated']);
  });

  it('says "near" for a provider within 3 km', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'near', rating: 3, ratingCount: 2, ...near }),
        createProvider({ id: 'middle', rating: 3, ratingCount: 2, ...middle }),
      ]),
    );

    const { body } = await search(`?${POINT}&sort=best`);

    expect(body.items.find((item: Item) => item.id === 'near').reasons).toEqual(['near']);
    expect(body.items.find((item: Item) => item.id === 'middle').reasons).toEqual([]);
  });

  it('gives the same order for the same providers in any input order', async () => {
    const providers = [
      createProvider({ id: 'a', rating: 4.2, ratingCount: 8, ...middle }),
      createProvider({ id: 'b', rating: 4.9, ratingCount: 30, ...far }),
      createProvider({ id: 'c', rating: 3.8, ratingCount: 12, ...near }),
    ];
    findMany.mockImplementation(fakeFindMany(providers));
    const first = ids((await search(`?${POINT}&radius=30&sort=best`)).body);
    findMany.mockImplementation(fakeFindMany([...providers].reverse()));
    const second = ids((await search(`?${POINT}&radius=30&sort=best`)).body);

    expect(second).toEqual(first);
  });

  it('keeps the other sorts without reasons', async () => {
    findMany.mockImplementation(fakeFindMany([createProvider({ id: 'a' })]));

    const { body } = await search('?sort=rating');

    expect(body.items[0]).not.toHaveProperty('reasons');
  });

  it('is accepted next to the filters and the pages', async () => {
    findMany.mockImplementation(fakeFindMany([createProvider({ id: 'a' })]));

    expect((await search('?sort=best&category=plumbing&page=1')).status).toBe(200);
  });
});

describe('platformPrior', () => {
  const item = (ratingAvg: number, ratingCount: number) => ({
    id: String(ratingAvg),
    ratingAvg,
    ratingCount,
    lowestPriceMin: null,
    distance: null,
  });

  it('is the average of the ratings, weighted by the number of reviews, with enough reviews', () => {
    expect(platformPrior([item(5, 20), item(4, 60)])).toBeCloseTo(4.25, 5);
  });

  it('is the default prior (4) with fewer reviews than MIN_REVIEWS_FOR_PRIOR', () => {
    expect(MIN_REVIEWS_FOR_PRIOR).toBe(50);
    expect(platformPrior([item(5, 1), item(4, 3)])).toBe(4);
  });

  it('is the default prior (4) when nobody has a review', () => {
    expect(platformPrior([item(0, 0)])).toBe(4);
    expect(platformPrior([])).toBe(4);
  });

  it('feeds the ranking: sortProviders(best) is deterministic', () => {
    const items = [item(4.5, 10), item(4.5, 10)];

    expect(sortProviders(items, 'best').map(({ id }) => id)).toEqual(['4.5', '4.5']);
  });
});
