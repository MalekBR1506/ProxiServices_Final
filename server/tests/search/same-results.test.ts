import { beforeEach, describe, expect, it, vi } from 'vitest';

import { haversineKm } from '@/lib/search/distance';
import type { ProvidersQuery } from '@/lib/search/params';
import { searchProviders } from '@/lib/search/query';
import { PAGE_SIZE, type SortKey } from '@/lib/search/sort';

import {
  createProvider,
  createService,
  fakeFindMany,
  type ProviderRow,
  resetFixtures,
} from '../helpers/providers';
import { searchProvidersBefore } from '../helpers/search-before';

// R32: the search now pages in the database (sort=rating without a point) or reads the light columns
// of every candidate first and the full rows of one page only (the other cases). The answer must be
// EXACTLY the one of the search before R32 (tests/helpers/search-before.ts): the same items in the
// same order, the same distances, reasons, totals and pages. Both run on the same fake database.

const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

const CENTER = { latitude: 36.8065, longitude: 10.1815 };
const CATEGORIES = ['plumbing', 'electricity', 'painting'];
// The area of a provider and its governorate (#124 replaced the delegation with these two).
const AREAS = [
  { area: 'Tunis', governorate: 'TUNIS' },
  { area: 'La Marsa', governorate: 'TUNIS' },
  { area: 'Ariana', governorate: 'ARIANA' },
  { area: 'Ben Arous', governorate: 'BEN_AROUS' },
];
const TITLES = ['Fuite d’eau', 'Prise électrique', 'Peinture salon', 'Débouchage 100%'];
const NAMES = ['Sami Trabelsi', 'Nadia Ben Ali', 'Karim Jaziri', 'Leila Karoui', 'Amine Gharbi'];
// Few values, so many providers share the same rating and the same number of reviews: the ties are
// where two orders could differ.
const RATINGS = [0, 3.5, 4, 4.5, 4.8, 5];
const COUNTS = [0, 1, 3, 10, 40];

// A small fixed random generator: the same providers at every run.
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

// The point 0.9 of the way to the corner of the box of `radiusKm`: inside the square that the
// database filters, outside the circle.
function corner(radiusKm: number) {
  const dLat = radiusKm / 111.2;
  const dLon = radiusKm / (111.2 * Math.cos((CENTER.latitude * Math.PI) / 180));
  return { lat: CENTER.latitude + 0.9 * dLat, lng: CENTER.longitude + 0.9 * dLon };
}

// North-east of the centre: a provider exactly on the edge when the radius is its distance. On the
// diagonal it is well inside the box, so the exact distance decides (<= keeps it).
const EDGE = {
  lat: CENTER.latitude + 3 / 111.2,
  lng: CENTER.longitude + 3 / (111.2 * Math.cos((CENTER.latitude * Math.PI) / 180)),
};
const EDGE_KM = haversineKm(CENTER, { latitude: EDGE.lat, longitude: EDGE.lng });

// Due north of the centre at exactly 5 km of haversine. The box counts 111.2 km per degree and the
// haversine about 111.195, so this point is a hair outside the box: the search leaves it out, before
// R32 and after (a known limit, not changed here).
const NORTH = { lat: CENTER.latitude + 5 / 111.195, lng: CENTER.longitude };
const NORTH_KM = haversineKm(CENTER, { latitude: NORTH.lat, longitude: NORTH.lng });

function world(): ProviderRow[] {
  resetFixtures();
  const next = random(42);
  const pick = <T>(list: readonly T[]) => list[Math.floor(next() * list.length)];
  const providers: ProviderRow[] = [];
  for (let n = 1; n <= 70; n += 1) {
    const hasPoint = next() > 0.15;
    const statusRoll = next();
    const serviceCount = next() < 0.05 ? 0 : 1 + Math.floor(next() * 3);
    providers.push(
      createProvider({
        // Seed ids and cuid-like ids, as in the real database.
        id:
          n % 3 === 0
            ? `seed-profile-${String(n).padStart(2, '0')}`
            : `cm${(n * 7919).toString(36)}x`,
        name: `${pick(NAMES)} ${n}`,
        ...pick(AREAS),
        lat: hasPoint ? CENTER.latitude + (next() - 0.5) * 0.4 : null,
        lng: hasPoint ? CENTER.longitude + (next() - 0.5) * 0.5 : null,
        categories: next() < 0.3 ? [pick(CATEGORIES), pick(CATEGORIES)] : [pick(CATEGORIES)],
        rating: pick(RATINGS),
        ratingCount: pick(COUNTS),
        status: statusRoll < 0.08 ? 'PENDING' : statusRoll < 0.12 ? 'SUSPENDED' : 'APPROVED',
        services: Array.from({ length: serviceCount }, () =>
          createService({
            title: pick(TITLES),
            priceMin: next() < 0.2 ? null : 20 + Math.floor(next() * 8) * 5,
          }),
        ),
      }),
    );
  }
  providers.push(
    createProvider({ id: 'cmedge', lat: EDGE.lat, lng: EDGE.lng, rating: 4, ratingCount: 3 }),
    createProvider({ id: 'cmcorner', ...corner(5), rating: 5, ratingCount: 40 }),
    createProvider({ id: 'cmnorth', lat: NORTH.lat, lng: NORTH.lng, rating: 4, ratingCount: 3 }),
  );
  return providers;
}

const POINTS: { name: string; query: ProvidersQuery }[] = [
  { name: 'no point', query: {} },
  { name: 'a point, default radius', query: { lat: CENTER.latitude, lng: CENTER.longitude } },
  { name: 'a point, radius 5', query: { lat: CENTER.latitude, lng: CENTER.longitude, radius: 5 } },
  {
    name: 'a point, the radius is exactly the distance of a provider',
    query: { lat: CENTER.latitude, lng: CENTER.longitude, radius: EDGE_KM },
  },
  {
    name: 'a point, radius 100',
    query: { lat: CENTER.latitude, lng: CENTER.longitude, radius: 100 },
  },
  { name: 'a point nobody is near', query: { lat: 33.8, lng: 10.1, radius: 5 } },
];

const FILTERS: { name: string; query: ProvidersQuery }[] = [
  { name: 'no filter', query: {} },
  { name: 'a category', query: { category: 'plumbing' } },
  { name: 'an area', query: { area: 'La Marsa' } },
  { name: 'the old delegation name of an area', query: { delegation: 'La Marsa' } },
  { name: 'a governorate', query: { governorate: 'TUNIS' } },
  { name: 'a text', query: { q: 'fuite' } },
  { name: 'a text with %', query: { q: '100%' } },
  { name: 'a category nobody has', query: { category: 'gardening' } },
  { name: 'everything', query: { category: 'painting', area: 'Tunis', q: 'peinture' } },
];

function sortsFor(query: ProvidersQuery): (SortKey | undefined)[] {
  const hasPoint = query.lat !== undefined;
  return hasPoint
    ? [undefined, 'distance', 'rating', 'price', 'best']
    : [undefined, 'rating', 'price', 'best'];
}

async function both(providers: ProviderRow[], query: ProvidersQuery) {
  const fake = fakeFindMany(providers);
  findMany.mockImplementation(fake);
  const after = await searchProviders(query);
  const before = await searchProvidersBefore({ providerProfile: { findMany: fake } }, query);
  return { after, before };
}

beforeEach(() => {
  findMany.mockReset();
});

describe('the search gives the same answer as before R32', () => {
  const providers = world();

  for (const point of POINTS) {
    for (const filter of FILTERS) {
      for (const sort of sortsFor(point.query)) {
        it(`${point.name}, ${filter.name}, sort=${sort ?? 'default'}: every page, and the page after`, async () => {
          const base = { ...point.query, ...filter.query, ...(sort ? { sort } : {}) };
          const first = await both(providers, base);
          expect(first.after).toEqual(first.before);

          const pages = Math.ceil(first.before.total / PAGE_SIZE);
          for (let page = 2; page <= pages + 1; page += 1) {
            const { after, before } = await both(providers, { ...base, page });
            expect(after).toEqual(before);
          }
        });
      }
    }
  }
});

describe('the cases that matter', () => {
  const providers = world();
  const center = { lat: CENTER.latitude, lng: CENTER.longitude };

  it('the world has ties, providers without a position and unlisted ones', () => {
    const listed = providers.filter((row) => row.status === 'APPROVED' && row.services.length > 0);
    const keys = listed.map((row) => `${row.ratingAvg}/${row.ratingCount}`);
    expect(new Set(keys).size).toBeLessThan(keys.length - 20);
    expect(listed.some((row) => row.latitude === null)).toBe(true);
    expect(listed.length).toBeLessThan(providers.length);
    expect(Math.ceil(listed.length / PAGE_SIZE)).toBeGreaterThan(3);
  });

  it('keeps the provider exactly on the edge of the radius', async () => {
    const { after, before } = await both(providers, { ...center, radius: EDGE_KM });
    expect(after.items.map((item) => item.id)).toContain('cmedge');
    expect(after).toEqual(before);
  });

  it('treats the point due north on the radius the same way as before (left out by the box)', async () => {
    const { after, before } = await both(providers, { ...center, radius: NORTH_KM });
    expect(after).toEqual(before);
    expect(after.items.map((item) => item.id)).not.toContain('cmnorth');
  });

  it('leaves out the provider in the corner of the box, outside the circle', async () => {
    const all: string[] = [];
    for (let page = 1; page <= 3; page += 1) {
      const { after } = await both(providers, { ...center, radius: 5, page });
      all.push(...after.items.map((item) => item.id));
    }
    expect(all).not.toContain('cmcorner');
  });

  it('asks the database for one page only with sort=rating and no point', async () => {
    await both(providers, { page: 2 });
    const pageCall = findMany.mock.calls.find((call) => call[0].take !== undefined)?.[0];
    expect(pageCall).toMatchObject({
      skip: PAGE_SIZE,
      take: PAGE_SIZE,
      orderBy: [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }],
    });
    // The total comes from the ids only.
    expect(findMany.mock.calls.some((call) => call[0].select?.services === undefined)).toBe(true);
  });

  it('reads the full rows of the page only, in the other cases', async () => {
    await both(providers, { ...center, sort: 'best' });
    const [light, page] = findMany.mock.calls.map((call) => call[0]);
    expect(light.select.user).toBeUndefined();
    expect(light.select.categories).toBeUndefined();
    expect(page.where.id.in.length).toBeLessThanOrEqual(PAGE_SIZE);
    expect(page.select.user).toBeDefined();
  });

  it('never shows a provider that stopped being listed between the two reads', async () => {
    const rows = world();
    const light = fakeFindMany(rows);
    const gone = rows.find((row) => row.status === 'APPROVED' && row.services.length > 0);
    findMany
      .mockImplementationOnce(light)
      .mockImplementationOnce(
        fakeFindMany(
          rows.map((row) => (row === gone ? { ...row, status: 'SUSPENDED' as const } : row)),
        ),
      );
    const result = await searchProviders({ sort: 'price' });
    expect(result.items.map((item) => item.id)).not.toContain(gone?.id);
  });
});
