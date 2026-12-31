import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/geo/search/route';
import { signToken } from '@/lib/auth/session';
import { resetRateLimits } from '@/lib/geo/rate-limit';
import { searchKey } from '@/lib/geo/place-cache';

// The position of the search (`lat` and `lng`): validation, what the services get, and the cache.
// No database and no network: Prisma gives a user, and `fetch` (the search service) is replaced.
const prismaMock = vi.hoisted(() => ({ user: { findUnique: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const SECRET = 'test-secret-for-geo-search-near-tests-0123456789abcdef';

function photon() {
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      features: [
        {
          geometry: { coordinates: [10.2, 36.8] },
          properties: { name: 'Lac 2', countrycode: 'TN', type: 'district', city: 'Tunis' },
        },
      ],
    }),
  });
}

async function search(query: string): Promise<Response> {
  const token = await signToken({ userId: 'user-1', role: 'CLIENT' });
  return GET(
    new Request(`http://localhost/api/geo/search${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  );
}

// The answers of the route are cached: each test searches its own words.
let counter = 0;
const words = () => `?q=near${++counter}`;

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  vi.stubEnv('TOMTOM_API_KEY', '');
  resetRateLimits();
  fetchMock.mockReset();
  photon();
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where }) => ({
    id: where.id,
    role: 'CLIENT',
    name: 'Amine',
    email: 'amine@example.tn',
    phone: '+21622123456',
    createdAt: new Date(0),
    emailVerifiedAt: null,
    passwordChangedAt: null,
    deletedAt: null,
    providerProfile: null,
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const askedUrl = () => new URL(String(fetchMock.mock.calls[0][0]));

describe('GET /api/geo/search with lat and lng', () => {
  it('gives the services the position rounded to 2 decimals, never the exact one', async () => {
    const response = await search(`${words()}&lat=36.806512&lng=10.181499`);

    expect(response.status).toBe(200);
    expect(askedUrl().searchParams.get('lat')).toBe('36.81');
    expect(askedUrl().searchParams.get('lon')).toBe('10.18');
  });

  it('asks with no position when none is given', async () => {
    await search(words());

    expect(askedUrl().searchParams.has('lat')).toBe(false);
  });

  it.each([
    ['&lat=36.8'],
    ['&lng=10.2'],
    ['&lat=abc&lng=10'],
    ['&lat=91&lng=10'],
    ['&lat=36&lng=181'],
  ])('answers 400 for %s', async (extra) => {
    const response = await search(`${words()}${extra}`);

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers a second search from the same square kilometre from the cache', async () => {
    const query = words();
    await search(`${query}&lat=36.8061&lng=10.1812`);
    await search(`${query}&lat=36.8072&lng=10.1823`);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('asks again from another place, and from no place', async () => {
    const query = words();
    await search(`${query}&lat=36.8&lng=10.18`);
    await search(`${query}&lat=33.7&lng=8.97`);
    await search(query);

    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

describe('searchKey', () => {
  it('has the position rounded to 2 decimals, and none without one', () => {
    const near = { latitude: 36.806, longitude: 10.1815 };

    expect(searchKey(' La  Marsa ', 'fr', near)).toBe('fr|la marsa|36.81|10.18');
    expect(searchKey('La Marsa', 'fr')).toBe('fr|la marsa');
  });
});
