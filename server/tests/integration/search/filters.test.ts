import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { searchProviders } from '@/lib/search/query';
import { prisma } from '@/lib/prisma';

import { disconnectDb, resetDb } from '../../helpers/db';

// R26 in the real test database (npm run test:integration): the rating and price filters of the
// search on MariaDB, where priceMin is a DECIMAL column and the price rule uses `some` and `none`.

// A fixed bcrypt hash: nobody logs in here.
const HASH = '$2b$10$abcdefghijklmnopqrstuuS2bS6Pbs2z8Fj3m6k3Cw6fOQ6m4O8e6';

async function provider(id: string, ratingAvg: number, prices: (number | null)[]) {
  const user = await prisma.user.create({
    data: { name: `Artisan ${id}`, email: `${id}@test.tn`, passwordHash: HASH, role: 'PROVIDER' },
  });
  const category = await prisma.category.findFirstOrThrow();
  await prisma.providerProfile.create({
    data: {
      id,
      userId: user.id,
      bio: '',
      phone: '+21698765432',
      ratingAvg,
      ratingCount: ratingAvg > 0 ? 5 : 0,
      status: 'APPROVED',
      categories: { connect: [{ id: category.id }] },
      services: {
        create: prices.map((priceMin, index) => ({
          categoryId: category.id,
          title: `Travaux ${index + 1}`,
          description: '',
          priceMin,
        })),
      },
    },
  });
}

beforeAll(async () => {
  await resetDb();
  await prisma.category.create({
    data: { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing', icon: 'x' },
  });
  await provider('two-prices', 4.8, [30, 80]);
  await provider('fifty', 4.2, [50.5]);
  await provider('dear', 3.5, [200]);
  await provider('no-price', 4.9, [null]);
  await provider('new', 0, [40]);
});

afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

const ids = (result: { items: { id: string }[] }) => result.items.map((item) => item.id).sort();

describe('the R26 filters in the real database', () => {
  it('minRating keeps the providers rated at least it, with the database paging', async () => {
    const result = await searchProviders({ minRating: 4.2, sort: 'rating' });
    expect(ids(result)).toEqual(['fifty', 'no-price', 'two-prices']);
    expect(result.total).toBe(3);
  });

  it('priceMin uses the lowest price of the services (a DECIMAL column)', async () => {
    const result = await searchProviders({ priceMin: 50 });
    expect(ids(result)).toEqual(['dear', 'fifty']);
  });

  it('priceMax keeps the decimals of the price', async () => {
    expect(ids(await searchProviders({ priceMax: 50 }))).toEqual(['new', 'two-prices']);
    expect(ids(await searchProviders({ priceMax: 50.5 }))).toEqual(['fifty', 'new', 'two-prices']);
  });

  it('a range, with the rating, and the total', async () => {
    const result = await searchProviders({
      priceMin: 30,
      priceMax: 60,
      minRating: 4,
      sort: 'price',
    });
    expect(result.items.map((item) => item.id)).toEqual(['two-prices', 'fifty']);
    expect(result.total).toBe(2);
  });

  it('leaves out a provider with no price only when a price is asked', async () => {
    expect(ids(await searchProviders({}))).toContain('no-price');
    expect(ids(await searchProviders({ priceMax: 1000 }))).not.toContain('no-price');
  });
});
