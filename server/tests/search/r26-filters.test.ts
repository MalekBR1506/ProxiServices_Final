import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { priceWhere } from '@/lib/search/query';

import { createProvider, createService, fakeFindMany, resetFixtures } from '../helpers/providers';

// R26: the distance, rating and price filters of GET /api/providers (lib/search/params.ts and
// lib/search/query.ts). Each filter is applied by the server, so `total` and the pages count only the
// providers that pass it, with every sort.

const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

const TUNIS = { latitude: 36.8065, longitude: 10.1815 };
const AT_TUNIS = `lat=${TUNIS.latitude}&lng=${TUNIS.longitude}`;

beforeEach(() => {
  resetFixtures();
  findMany.mockReset();
});

async function search(query: string) {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  return { status: response.status, body: await response.json() };
}
const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id);

// A provider whose services start at these prices (null: a service without a price).
const priced = (id: string, prices: (number | null)[], rating = 4) =>
  createProvider({
    id,
    rating,
    lat: TUNIS.latitude,
    lng: TUNIS.longitude,
    services: prices.map((priceMin) => createService({ priceMin })),
  });

describe('the parameters', () => {
  it.each([
    ['minRating=6', 'minRating'],
    ['minRating=-1', 'minRating'],
    ['minRating=abc', 'minRating'],
    ['priceMin=-5', 'priceMin'],
    ['priceMax=100001', 'priceMax'],
    ['priceMin=', 'priceMin'],
  ])('refuses %s', async (query, field) => {
    const { status, body } = await search(`?${query}`);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields[field]).toBeDefined();
    expect(findMany).not.toHaveBeenCalled();
  });

  it('refuses a priceMax below the priceMin, on priceMax', async () => {
    const { status, body } = await search('?priceMin=100&priceMax=50');
    expect(status).toBe(400);
    expect(body.error.fields).toEqual({ priceMax: 'priceMax must not be below priceMin' });
  });

  it('accepts the ends of each range, and a priceMin equal to the priceMax', async () => {
    findMany.mockImplementation(fakeFindMany([]));
    for (const query of [
      'minRating=0',
      'minRating=5',
      'minRating=4.5',
      'priceMin=40&priceMax=40',
    ]) {
      expect((await search(`?${query}`)).status).toBe(200);
    }
  });
});

describe('minRating', () => {
  const providers = () => [
    createProvider({ id: 'top', rating: 4.9, ratingCount: 30 }),
    createProvider({ id: 'good', rating: 4.5, ratingCount: 10 }),
    createProvider({ id: 'fair', rating: 3.2, ratingCount: 4 }),
    createProvider({ id: 'new', rating: 0, ratingCount: 0 }),
  ];

  it('keeps the providers rated at least the minimum (the minimum itself included)', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    const { body } = await search('?minRating=4.5');
    expect(ids(body)).toEqual(['top', 'good']);
    expect(body.total).toBe(2);
  });

  it('leaves out a provider with no review as soon as the minimum is above 0', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    expect(ids((await search('?minRating=1')).body)).not.toContain('new');
    expect(ids((await search('?minRating=0')).body)).toContain('new');
  });

  it('does not change the order: sort=price with a minimum stays sorted by price', async () => {
    findMany.mockImplementation(
      fakeFindMany([priced('cheap', [20], 4.6), priced('dear', [90], 4.9), priced('low', [10], 2)]),
    );
    const { body } = await search('?minRating=4.5&sort=price');
    expect(ids(body)).toEqual(['cheap', 'dear']);
  });

  it('counts the total and the pages of the database paging (no point, sort=rating)', async () => {
    const many = Array.from({ length: 30 }, (_, index) =>
      createProvider({ id: `p${String(index).padStart(2, '0')}`, rating: index % 2 ? 4.8 : 3 }),
    );
    findMany.mockImplementation(fakeFindMany(many));
    const first = await search('?minRating=4.5&sort=rating');
    expect(first.body.total).toBe(15);
    expect(first.body.items).toHaveLength(12);
    expect(first.body.hasMore).toBe(true);
    const second = await search('?minRating=4.5&sort=rating&page=2');
    expect(second.body.items).toHaveLength(3);
    expect(second.body.hasMore).toBe(false);
    const all = [...ids(first.body), ...ids(second.body)];
    expect(new Set(all).size).toBe(15);
    expect(
      [...first.body.items, ...second.body.items].every(
        (item: { ratingAvg: number }) => item.ratingAvg >= 4.5,
      ),
    ).toBe(true);
  });
});

describe('the price range: the "from" price is the lowest priceMin of the services', () => {
  const providers = () => [
    priced('two-prices', [30, 80]),
    priced('fifty', [50]),
    priced('dear', [200]),
    priced('no-price', [null]),
    priced('half-priced', [null, 60]),
  ];

  it('priceMin keeps the providers whose lowest price is at least it', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    // "two-prices" starts at 30, so it is below 50 even if one of its services costs 80.
    expect(ids((await search('?priceMin=50&sort=price')).body)).toEqual([
      'fifty',
      'half-priced',
      'dear',
    ]);
  });

  it('priceMax keeps the providers whose lowest price is at most it', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    expect(ids((await search('?priceMax=50&sort=price')).body)).toEqual(['two-prices', 'fifty']);
  });

  it('a range keeps both ends', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    const { body } = await search('?priceMin=30&priceMax=60&sort=price');
    expect(ids(body)).toEqual(['two-prices', 'fifty', 'half-priced']);
    expect(body.total).toBe(3);
  });

  it('leaves out a provider with no price at all once a price is asked, not before', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    expect(ids((await search('?priceMax=1000')).body)).not.toContain('no-price');
    expect(ids((await search('?priceMin=0')).body)).not.toContain('no-price');
    expect(ids((await search('')).body)).toContain('no-price');
  });

  it('works with a point and the distance sort', async () => {
    findMany.mockImplementation(fakeFindMany(providers()));
    const { body } = await search(`?${AT_TUNIS}&radius=5&priceMax=60&sort=distance`);
    expect(ids(body).sort()).toEqual(['fifty', 'half-priced', 'two-prices']);
    expect(body.total).toBe(3);
  });

  it('is written for the database: nothing without a price, then "some" and "none"', () => {
    expect(priceWhere(undefined, undefined)).toEqual([]);
    expect(priceWhere(undefined, 60)).toEqual([{ services: { some: { priceMin: { lte: 60 } } } }]);
    expect(priceWhere(30, undefined)).toEqual([
      { services: { some: { priceMin: { not: null } } } },
      { services: { none: { priceMin: { lt: 30 } } } },
    ]);
  });
});

describe('the distance (1 to 50 km on the app)', () => {
  // 0.081 degree of latitude is about 9 km north of Tunis.
  const providers = () => [
    createProvider({ id: 'here', lat: TUNIS.latitude, lng: TUNIS.longitude }),
    createProvider({ id: 'nine-km', lat: TUNIS.latitude + 0.081, lng: TUNIS.longitude }),
    createProvider({ id: 'forty-km', lat: TUNIS.latitude + 0.36, lng: TUNIS.longitude }),
  ];

  it.each([
    [1, ['here']],
    [10, ['here', 'nine-km']],
    [50, ['here', 'nine-km', 'forty-km']],
  ])('radius=%i keeps the providers within it', async (radius, expected) => {
    findMany.mockImplementation(fakeFindMany(providers()));
    const { body } = await search(`?${AT_TUNIS}&radius=${radius}&sort=distance`);
    expect(ids(body)).toEqual(expected);
    expect(body.total).toBe(expected.length);
  });

  it('adds up with the rating and the price', async () => {
    const list = [
      priced('near-good-cheap', [20], 4.8),
      priced('near-bad', [20], 2),
      createProvider({
        id: 'far-good-cheap',
        rating: 4.8,
        lat: TUNIS.latitude + 0.36,
        lng: TUNIS.longitude,
        services: [createService({ priceMin: 20 })],
      }),
    ];
    findMany.mockImplementation(fakeFindMany(list));
    const { body } = await search(`?${AT_TUNIS}&radius=10&minRating=4&priceMax=30`);
    expect(ids(body)).toEqual(['near-good-cheap']);
  });
});
