import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as listCategoriesRoute } from '@/app/api/categories/route';
import { listedWhere } from '@/lib/search/listed';
import { searchProviders } from '@/lib/search/query';

// No database: the Prisma module is replaced by a fake that applies the `where` of the query to
// in-memory providers. It only understands the two keys of the rule (status, services.some), so the
// tests fail if a query forgets the rule or builds its own filter.
type Status = 'PENDING' | 'APPROVED' | 'SUSPENDED';
type FakeProvider = { id: string; status: Status; services: { id: string }[] };

const { state } = vi.hoisted(() => ({ state: { providers: [] as unknown[] } }));

function matches(provider: FakeProvider, where: Record<string, unknown>): boolean {
  if (where.status !== undefined && provider.status !== where.status) return false;
  if (where.services !== undefined && provider.services.length === 0) return false;
  return true;
}

// The badges have their own tests (tests/badges/): here no provider has one.
vi.mock('@/lib/badges/batch', () => ({ providerBadgesFor: async () => new Map() }));
vi.mock('@/lib/prisma', () => ({
  prisma: {
    providerProfile: {
      findMany: async ({ where }: { where: Record<string, unknown> }) =>
        (state.providers as FakeProvider[]).filter((provider) => matches(provider, where)),
    },
    category: {
      findMany: async () => [
        {
          id: 'cat-1',
          slug: 'plumbing',
          nameFr: 'Plomberie',
          nameAr: 'سباكة',
          nameEn: 'Plumbing',
          icon: 'water',
          _count: {
            providers: (state.providers as FakeProvider[]).filter((provider) =>
              matches(provider, listedWhere),
            ).length,
          },
        },
      ],
    },
  },
}));

function provider(id: string, status: Status, withService = true) {
  return {
    id,
    bio: null,
    delegation: 'Ben Arous',
    latitude: null,
    longitude: null,
    ratingAvg: 4,
    ratingCount: 3,
    user: { name: `Provider ${id}` },
    categories: [],
    services: withService
      ? [
          {
            id: `service-${id}`,
            title: 'Fuite',
            priceMin: null,
            priceMax: null,
            durationMin: 60,
          },
        ]
      : [],
    status,
  };
}

beforeEach(() => {
  state.providers = [
    provider('approved', 'APPROVED'),
    provider('pending', 'PENDING'),
    provider('suspended', 'SUSPENDED'),
    provider('approved-empty', 'APPROVED', false),
  ];
});

describe('listedWhere', () => {
  it('is approved AND at least one service', () => {
    expect(listedWhere).toEqual({ status: 'APPROVED', services: { some: {} } });
  });
});

describe('the search lists only approved providers', () => {
  it('does not list a PENDING or a SUSPENDED provider', async () => {
    const { items } = await searchProviders({});

    expect(items.map((item) => item.id)).toEqual(['approved']);
  });

  it('lists a provider again once it is approved', async () => {
    state.providers = [provider('pending', 'PENDING')];
    expect((await searchProviders({})).items).toHaveLength(0);

    state.providers = [provider('pending', 'APPROVED')];
    expect((await searchProviders({})).items).toHaveLength(1);
  });
});

describe('providerCount counts only approved providers', () => {
  it('does not count a PENDING or a SUSPENDED provider', async () => {
    const { items } = await (await listCategoriesRoute()).json();

    expect(items[0].providerCount).toBe(1);
  });

  it('is 0 when nobody is approved', async () => {
    state.providers = [provider('pending', 'PENDING'), provider('suspended', 'SUSPENDED')];

    const { items } = await (await listCategoriesRoute()).json();

    expect(items[0].providerCount).toBe(0);
  });
});
