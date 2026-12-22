import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { PAGE_SIZE } from '@/lib/search/sort';

import { createProvider, fakeFindMany, resetFixtures } from '../helpers/providers';

// The search sends the badges of each provider of the page (GET /api/providers), and they never change
// the order. The badges themselves are a fake here: the rules are tested in rules.test.ts and
// boundaries.test.ts, the queries in batch.test.ts.
const findMany = vi.hoisted(() => vi.fn());
const providerBadgesFor = vi.hoisted(() => vi.fn());
vi.mock('@/lib/badges/batch', () => ({ providerBadgesFor }));
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

async function search(query = '') {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  return response.json();
}

beforeEach(() => {
  resetFixtures();
  findMany.mockReset();
  providerBadgesFor.mockReset();
});

describe('GET /api/providers: badges', () => {
  it('sends the badges of each provider, and [] for a provider without one', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'top', rating: 4.9, ratingCount: 20 }),
        createProvider({ id: 'plain', rating: 4.1, ratingCount: 4 }),
      ]),
    );
    providerBadgesFor.mockResolvedValue(
      new Map([['top', [{ id: 'VERIFIED' }, { id: 'TOP_RATED' }]]]),
    );

    const body = await search();

    expect(
      body.items.map((item: { id: string; badges: unknown }) => [item.id, item.badges]),
    ).toEqual([
      ['top', [{ id: 'VERIFIED' }, { id: 'TOP_RATED' }]],
      ['plain', []],
    ]);
  });

  it('asks once, for the providers of the page only', async () => {
    const providers = Array.from({ length: PAGE_SIZE + 3 }, (_, index) =>
      createProvider({ id: `p-${String(index).padStart(2, '0')}`, rating: 5 - index / 100 }),
    );
    findMany.mockImplementation(fakeFindMany(providers));
    providerBadgesFor.mockResolvedValue(new Map());

    const body = await search();

    expect(providerBadgesFor).toHaveBeenCalledTimes(1);
    expect(providerBadgesFor.mock.calls[0][0]).toEqual(
      body.items.map((item: { id: string }) => item.id),
    );
    expect(providerBadgesFor.mock.calls[0][0]).toHaveLength(PAGE_SIZE);
  });

  it('never changes the order: a provider with many badges stays where the sort put it', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'best', rating: 4.9, ratingCount: 30 }),
        createProvider({ id: 'second', rating: 4.5, ratingCount: 30 }),
        createProvider({ id: 'third', rating: 4.2, ratingCount: 30 }),
      ]),
    );
    providerBadgesFor.mockResolvedValue(new Map());
    const withoutBadges = (await search('?sort=rating')).items.map(
      (item: { id: string }) => item.id,
    );

    providerBadgesFor.mockResolvedValue(
      new Map([
        [
          'third',
          [{ id: 'VERIFIED' }, { id: 'FAST_REPLY' }, { id: 'RELIABLE' }, { id: 'JOBS_100' }],
        ],
      ]),
    );
    const withBadges = (await search('?sort=rating')).items.map((item: { id: string }) => item.id);

    expect(withBadges).toEqual(withoutBadges);
    expect(withBadges).toEqual(['best', 'second', 'third']);
  });
});
