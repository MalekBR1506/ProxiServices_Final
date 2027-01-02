import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchProviders } from '@/lib/search/query';

import {
  createProvider,
  createService,
  fakeFindMany,
  matchesWhere,
  resetFixtures,
} from '../helpers/providers';

const findMany = vi.hoisted(() => vi.fn());
// The badges have their own tests (tests/badges/): here no provider has one.
vi.mock('@/lib/badges/batch', () => ({ providerBadgesFor: async () => new Map() }));
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

beforeEach(() => {
  resetFixtures();
  findMany.mockReset();
});

describe('provider fixtures', () => {
  it('createProvider gives a listed provider with one service by default', () => {
    const provider = createProvider();
    expect(provider.id).toBe('provider-1');
    expect(provider.status).toBe('APPROVED');
    expect(provider.services).toHaveLength(1);
    expect(provider.latitude).toBeNull();
    expect(provider.categories.map((category) => category.slug)).toEqual(['plumbing']);
  });

  it('createProvider takes the delegation, position, categories and rating', () => {
    const provider = createProvider({
      delegation: 'La Marsa',
      lat: 36.88,
      lng: 10.32,
      categories: ['electricity', 'cleaning'],
      rating: 4.7,
    });
    expect(provider).toMatchObject({
      delegation: 'La Marsa',
      latitude: 36.88,
      longitude: 10.32,
      ratingAvg: 4.7,
    });
    expect(provider.categories.map((category) => category.slug)).toEqual([
      'electricity',
      'cleaning',
    ]);
  });

  it('createService keeps prices as Prisma returns them', () => {
    const service = createService({ priceMin: 25, priceMax: null });
    expect(service.priceMin?.toNumber()).toBe(25);
    expect(service.priceMax).toBeNull();
  });

  it('matchesWhere refuses a key it does not know', () => {
    expect(() => matchesWhere(createProvider(), { bio: 'x' })).toThrow(/does not know/);
  });

  it('works with the search: only the listed providers are found', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'ok' }),
        createProvider({ id: 'pending', status: 'PENDING' }),
        createProvider({ id: 'no-service', services: [] }),
      ]),
    );
    const result = await searchProviders({});
    expect(result.items.map((item) => item.id)).toEqual(['ok']);
    expect(result.items[0].services[0].priceMin).toBe(40);
  });
});
