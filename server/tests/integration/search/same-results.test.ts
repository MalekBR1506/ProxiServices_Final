import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { ProvidersQuery } from '@/lib/search/params';
import { searchProviders } from '@/lib/search/query';
import { PAGE_SIZE, type SortKey } from '@/lib/search/sort';
import { prisma } from '@/lib/prisma';

import { disconnectDb, resetDb } from '../../helpers/db';
import { searchProvidersBefore } from '../../helpers/search-before';

// R32 in the real test database (npm run test:integration): the new search (the database sorts and
// pages sort=rating, the other sorts read light columns first) gives the same answer as the search
// before R32 (tests/helpers/search-before.ts). Here MariaDB itself orders the rows, so the test also
// checks that ORDER BY ratingAvg, ratingCount, id (collation utf8mb4_unicode_ci) is the order of
// JavaScript for the ids we use: cuids and seed ids.

const CENTER = { latitude: 36.8065, longitude: 10.1815 };
const RATINGS = [0, 4, 4.5, 4.8, 5];
const COUNTS = [0, 3, 10];
const TITLES = ['Fuite d’eau', 'Prise électrique', 'Peinture salon'];
// A fixed bcrypt hash: nobody logs in here, and hashing 45 passwords would only slow the test.
const HASH = '$2b$10$abcdefghijklmnopqrstuuS2bS6Pbs2z8Fj3m6k3Cw6fOQ6m4O8e6';

beforeAll(async () => {
  await resetDb();
  const slugs = ['plumbing', 'electricity', 'painting'];
  const categories = await Promise.all(
    slugs.map((slug) =>
      prisma.category.create({
        data: { slug, nameFr: slug, nameAr: 'سباكة', nameEn: slug, icon: 'build' },
      }),
    ),
  );

  for (let n = 1; n <= 45; n += 1) {
    const id =
      n % 3 === 0 ? `seed-profile-${String(n).padStart(2, '0')}` : `cm${(n * 7919).toString(36)}x`;
    const category = categories[n % categories.length];
    const user = await prisma.user.create({
      data: {
        name: `Artisan ${n}`,
        email: `artisan-${n}@test.tn`,
        passwordHash: HASH,
        role: 'PROVIDER',
      },
    });
    await prisma.providerProfile.create({
      data: {
        id,
        userId: user.id,
        bio: n % 4 === 0 ? 'Fuite, débouchage' : 'Travaux',
        phone: '+21698765432',
        area: n % 2 === 0 ? 'Tunis' : 'La Marsa',
        governorate: n % 3 === 0 ? 'ARIANA' : 'TUNIS',
        // Every 7th provider has no position.
        latitude: n % 7 === 0 ? null : CENTER.latitude + ((n % 9) - 4) * 0.02,
        longitude: n % 7 === 0 ? null : CENTER.longitude + ((n % 11) - 5) * 0.02,
        ratingAvg: RATINGS[n % RATINGS.length],
        ratingCount: COUNTS[n % COUNTS.length],
        // Every 10th provider is not listed.
        status: n % 10 === 0 ? 'PENDING' : 'APPROVED',
        categories: { connect: [{ id: category.id }] },
        services: {
          create: [
            {
              categoryId: category.id,
              title: TITLES[n % TITLES.length],
              description: '',
              priceMin: n % 5 === 0 ? null : 20 + (n % 6) * 5,
            },
          ],
        },
      },
    });
  }
});

afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

const QUERIES: ProvidersQuery[] = [
  {},
  { category: 'plumbing' },
  { area: 'Tunis' },
  { governorate: 'TUNIS' },
  { q: 'fuite' },
  { lat: CENTER.latitude, lng: CENTER.longitude },
  { lat: CENTER.latitude, lng: CENTER.longitude, radius: 5 },
  { lat: CENTER.latitude, lng: CENTER.longitude, category: 'painting' },
];

function sortsFor(query: ProvidersQuery): (SortKey | undefined)[] {
  return query.lat !== undefined
    ? [undefined, 'distance', 'rating', 'price', 'best']
    : [undefined, 'rating', 'price', 'best'];
}

describe('the search in the real database', () => {
  it('has more than three pages of listed providers, with ties', async () => {
    const listed = await prisma.providerProfile.count({ where: { status: 'APPROVED' } });
    expect(listed).toBeGreaterThan(3 * PAGE_SIZE);
  });

  for (const query of QUERIES) {
    for (const sort of sortsFor(query)) {
      it(`${JSON.stringify(query)} sort=${sort ?? 'default'}: the same pages as before R32`, async () => {
        const base = { ...query, ...(sort ? { sort } : {}) };
        const first = await searchProviders(base);
        expect(first).toEqual(await searchProvidersBefore(prisma, base));
        const pages = Math.ceil(first.total / PAGE_SIZE);
        for (let page = 2; page <= pages + 1; page += 1) {
          expect(await searchProviders({ ...base, page })).toEqual(
            await searchProvidersBefore(prisma, { ...base, page }),
          );
        }
      });
    }
  }
});
