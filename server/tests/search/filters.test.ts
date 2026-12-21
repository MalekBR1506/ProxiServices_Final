import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { haversineKm } from '@/lib/search/distance';

import { createProvider, createService, fakeFindMany, resetFixtures } from '../helpers/providers';

// GET /api/providers: the category and delegation filters, the radius and the distance sort. No
// database: findMany is a fake (tests/helpers/providers.ts) that applies the `where` of the search to
// in-memory providers, and the distance is computed by the real code. The parameters themselves
// (bad values, lat without lng...) are in tests/search/pagination.test.ts and lib/search/params.test.ts.
const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

// The searched point: the centre of Tunis.
const TUNIS = { latitude: 36.8065, longitude: 10.1815 };
const near = (lat: number, lng: number) => ({ lat, lng });
// About 5.1 km, 6.8 km, 6.8 km and 15 km from the centre of Tunis.
const LAC = near(36.83, 10.23);
const BEN_AROUS = near(36.7531, 10.2189);
const ARIANA = near(36.8665, 10.1647);
const LA_MARSA = near(36.8782, 10.3247);

async function search(query: string) {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  return { status: response.status, body: await response.json() };
}
const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id);
const km = (position: { lat: number; lng: number }) =>
  Math.round(haversineKm(TUNIS, { latitude: position.lat, longitude: position.lng }) * 10) / 10;
const AT_TUNIS = `lat=${TUNIS.latitude}&lng=${TUNIS.longitude}`;

beforeEach(() => {
  resetFixtures();
  findMany.mockReset();
});

describe('GET /api/providers: category filter', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'plumber', categories: ['plumbing'] }),
        createProvider({ id: 'electrician', categories: ['electricity'] }),
        createProvider({ id: 'both', categories: ['plumbing', 'electricity'] }),
      ]),
    );
  });

  it('returns only the providers of the category', async () => {
    const { status, body } = await search('?category=electricity');
    expect(status).toBe(200);
    expect(ids(body).sort()).toEqual(['both', 'electrician']);
  });

  it('returns every listed provider without a category', async () => {
    const { body } = await search('');
    expect(ids(body)).toHaveLength(3);
    expect(body.total).toBe(3);
  });

  it('answers an empty list, not an error, for a category nobody has', async () => {
    const { status, body } = await search('?category=gardening');
    expect(status).toBe(200);
    expect(body).toMatchObject({ items: [], total: 0, hasMore: false });
  });

  it('asks the database for the slug that was sent, next to the listed rule', async () => {
    await search('?category=plumbing');
    expect(findMany.mock.calls[0][0].where).toMatchObject({
      status: 'APPROVED',
      services: { some: {} },
      categories: { some: { slug: 'plumbing' } },
    });
  });
});

describe('GET /api/providers: delegation filter (matches the area)', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'marsa-plumber', area: 'La Marsa', categories: ['plumbing'] }),
        createProvider({
          id: 'marsa-electrician',
          area: 'La Marsa',
          categories: ['electricity'],
        }),
        createProvider({ id: 'ariana', area: 'Ariana Ville', categories: ['plumbing'] }),
      ]),
    );
  });

  it('returns only the providers of the delegation', async () => {
    const { body } = await search(`?delegation=${encodeURIComponent('La Marsa')}`);
    expect(ids(body).sort()).toEqual(['marsa-electrician', 'marsa-plumber']);
  });

  it('is an exact match: a part of the name finds nothing', async () => {
    const { body } = await search('?delegation=Marsa');
    expect(body.items).toEqual([]);
  });

  it('combines with the category', async () => {
    const { body } = await search(
      `?delegation=${encodeURIComponent('La Marsa')}&category=plumbing`,
    );
    expect(ids(body)).toEqual(['marsa-plumber']);
  });

  it('does not list a provider that is not approved, even in the right delegation', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'ok', area: 'La Marsa' }),
        createProvider({ id: 'suspended', area: 'La Marsa', status: 'SUSPENDED' }),
        createProvider({ id: 'pending', area: 'La Marsa', status: 'PENDING' }),
        createProvider({ id: 'no-service', area: 'La Marsa', services: [] }),
      ]),
    );
    const { body } = await search(`?delegation=${encodeURIComponent('La Marsa')}`);
    expect(ids(body)).toEqual(['ok']);
  });
});

describe('GET /api/providers: radius', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'lac', ...LAC }),
        createProvider({ id: 'ben-arous', ...BEN_AROUS }),
        createProvider({ id: 'la-marsa', ...LA_MARSA }),
        createProvider({ id: 'no-position' }),
      ]),
    );
  });

  it('uses a radius of 10 km when none is sent', async () => {
    const { body } = await search(`?${AT_TUNIS}`);
    expect(ids(body)).toEqual(['lac', 'ben-arous']);
  });

  it('keeps the providers inside the radius that was sent', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=6`);
    expect(ids(body)).toEqual(['lac']);
  });

  it('a larger radius adds the farther providers', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=20`);
    expect(ids(body)).toEqual(['lac', 'ben-arous', 'la-marsa']);
  });

  it('leaves out a provider without a position when a point is given', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=100`);
    expect(ids(body)).not.toContain('no-position');
  });

  it('keeps a provider without a position when there is no point, with no distance', async () => {
    const { body } = await search('');
    expect(ids(body)).toContain('no-position');
    for (const item of body.items) expect(item).not.toHaveProperty('distanceKm');
  });

  it('answers an empty list when nobody is inside the radius', async () => {
    const { status, body } = await search('?lat=35&lng=9&radius=1');
    expect(status).toBe(200);
    expect(body.items).toEqual([]);
  });

  it('adds a distanceKm rounded to one decimal to every item', async () => {
    const { body } = await search(`?${AT_TUNIS}`);
    expect(body.items.map((item: { distanceKm: number }) => item.distanceKm)).toEqual([
      km(LAC),
      km(BEN_AROUS),
    ]);
  });

  it('combines the radius with the category', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'lac-plumber', categories: ['plumbing'], ...LAC }),
        createProvider({ id: 'lac-electrician', categories: ['electricity'], ...LAC }),
        createProvider({ id: 'marsa-plumber', categories: ['plumbing'], ...LA_MARSA }),
      ]),
    );
    const { body } = await search(`?${AT_TUNIS}&category=plumbing`);
    expect(ids(body)).toEqual(['lac-plumber']);
  });
});

describe('GET /api/providers: distance sort', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'ariana', rating: 5, ...ARIANA }),
        createProvider({ id: 'ben-arous', rating: 3, ...BEN_AROUS }),
        createProvider({ id: 'lac', rating: 4, ...LAC }),
        createProvider({ id: 'la-marsa', rating: 1, ...LA_MARSA }),
      ]),
    );
  });

  it('puts the nearest first when a point is given, without sort', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=20`);
    expect(ids(body)).toEqual(['lac', 'ben-arous', 'ariana', 'la-marsa']);
  });

  it('sort=distance gives the same order, with growing distances', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=20&sort=distance`);
    expect(ids(body)).toEqual(['lac', 'ben-arous', 'ariana', 'la-marsa']);
    const distances: number[] = body.items.map((item: { distanceKm: number }) => item.distanceKm);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
  });

  it('sort=rating wins over the distance, and the distance is still given', async () => {
    const { body } = await search(`?${AT_TUNIS}&radius=20&sort=rating`);
    expect(ids(body)).toEqual(['ariana', 'lac', 'ben-arous', 'la-marsa']);
    expect(body.items[0].distanceKm).toBe(km(ARIANA));
  });

  it('sorts by rating without a point, best first', async () => {
    const { body } = await search('');
    expect(ids(body)).toEqual(['ariana', 'lac', 'ben-arous', 'la-marsa']);
  });

  it('breaks an equal distance with the better rating', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'worse', rating: 2, ...LAC }),
        createProvider({ id: 'better', rating: 4.5, ...LAC }),
      ]),
    );
    const { body } = await search(`?${AT_TUNIS}`);
    expect(ids(body)).toEqual(['better', 'worse']);
  });

  it('sorts by the lowest price when sort=price', async () => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({ id: 'dear', ...LAC, services: [createService({ priceMin: 90 })] }),
        createProvider({ id: 'cheap', ...BEN_AROUS, services: [createService({ priceMin: 20 })] }),
      ]),
    );
    const { body } = await search(`?${AT_TUNIS}&sort=price`);
    expect(ids(body)).toEqual(['cheap', 'dear']);
  });
});

describe('GET /api/providers: governorate and area', () => {
  beforeEach(() => {
    findMany.mockImplementation(
      fakeFindMany([
        createProvider({
          id: 'sfax-1',
          area: 'Sfax',
          governorate: 'SFAX',
          ...near(34.745, 10.755),
        }),
        createProvider({
          id: 'sfax-2',
          area: 'Sfax',
          governorate: 'SFAX',
          categories: ['cleaning'],
        }),
        createProvider({ id: 'sousse', area: 'Sousse', governorate: 'SOUSSE' }),
        createProvider({ id: 'marsa', area: 'La Marsa', governorate: 'TUNIS' }),
        createProvider({ id: 'no-position', area: null, governorate: null }),
      ]),
    );
  });

  it('returns only the providers of the governorate', async () => {
    const { status, body } = await search('?governorate=SFAX');
    expect(status).toBe(200);
    expect(ids(body).sort()).toEqual(['sfax-1', 'sfax-2']);
  });

  it('combines the governorate with the category', async () => {
    const { body } = await search('?governorate=SFAX&category=cleaning');
    expect(ids(body)).toEqual(['sfax-2']);
  });

  it('filters on the area with `area`, like the old `delegation`', async () => {
    expect(ids((await search('?area=Sousse')).body)).toEqual(['sousse']);
    expect(ids((await search('?delegation=Sousse')).body)).toEqual(['sousse']);
  });

  it('answers 400 VALIDATION_ERROR for a governorate that is not one of the 24', async () => {
    for (const value of ['sfax', 'GRAND_TUNIS', '']) {
      const { status, body } = await search(`?governorate=${value}`);
      expect(status).toBe(400);
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(Object.keys(body.error.fields)).toEqual(['governorate']);
    }
  });

  it('sends the governorate and the area of each item, and the old delegation with the same value', async () => {
    const { body } = await search('?governorate=SOUSSE');
    expect(body.items[0]).toMatchObject({
      governorate: 'SOUSSE',
      area: 'Sousse',
      delegation: 'Sousse',
    });
  });

  it('sends null and an empty delegation for a provider without a position yet', async () => {
    const { body } = await search('');
    const item = body.items.find((candidate: { id: string }) => candidate.id === 'no-position');
    expect(item).toMatchObject({ governorate: null, area: null, delegation: '' });
  });

  it('searches around a point anywhere in Tunisia', async () => {
    const { status, body } = await search('?lat=34.74&lng=10.76&radius=5');
    expect(status).toBe(200);
    expect(ids(body)).toEqual(['sfax-1']);
  });

  it('answers 400 OUTSIDE_TUNISIA for a point abroad, without asking the database', async () => {
    const { status, body } = await search('?lat=48.8566&lng=2.3522&radius=10');
    expect(status).toBe(400);
    expect(body).toEqual({
      error: { code: 'OUTSIDE_TUNISIA', message: 'This position is outside Tunisia.' },
    });
    expect(findMany).not.toHaveBeenCalled();
  });
});
