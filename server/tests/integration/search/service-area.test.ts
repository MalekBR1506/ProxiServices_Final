import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Prisma } from '@/app/generated/prisma/client';
import { searchProviders } from '@/lib/search/query';
import { prisma } from '@/lib/prisma';

import { disconnectDb, resetDb } from '../../helpers/db';

// R15 in the real test database (npm run test:integration): the JSON column serviceArea, the filter
// `serviceArea: { not: DbNull }` of the search on MariaDB, and the service area rule end to end.

const TUNIS = { latitude: 36.8065, longitude: 10.1815 };
// A fixed bcrypt hash: nobody logs in here.
const HASH = '$2b$10$abcdefghijklmnopqrstuuS2bS6Pbs2z8Fj3m6k3Cw6fOQ6m4O8e6';
const SQUARE = {
  type: 'Polygon',
  coordinates: [
    [
      [10.1, 36.75],
      [10.3, 36.75],
      [10.3, 36.9],
      [10.1, 36.9],
      [10.1, 36.75],
    ],
  ],
};

async function provider(
  id: string,
  position: { latitude: number; longitude: number } | null,
  serviceArea: object | null,
) {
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
      latitude: position?.latitude ?? null,
      longitude: position?.longitude ?? null,
      serviceArea: serviceArea === null ? Prisma.DbNull : (serviceArea as Prisma.InputJsonValue),
      status: 'APPROVED',
      categories: { connect: [{ id: category.id }] },
      services: { create: [{ categoryId: category.id, title: 'Travaux', description: '' }] },
    },
  });
}

beforeAll(async () => {
  await resetDb();
  await prisma.category.create({
    data: { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing', icon: 'x' },
  });
  // Base in Bizerte (about 60 km), drawn square around Tunis.
  await provider('square-far', { latitude: 37.27, longitude: 9.87 }, SQUARE);
  // Base in Tunis, zone only around La Marsa.
  await provider('marsa-only', TUNIS, { type: 'circle', center: [10.3247, 36.8782], radiusKm: 5 });
  // No area, about 5 km away.
  await provider('near-no-area', { latitude: 36.83, longitude: 10.23 }, null);
  // No area, about 15 km away.
  await provider('far-no-area', { latitude: 36.8782, longitude: 10.3247 }, null);
});

afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

describe('the service area in the real database', () => {
  it('stores the JSON and reads it back the same', async () => {
    const row = await prisma.providerProfile.findUniqueOrThrow({
      where: { id: 'square-far' },
      select: { serviceArea: true },
    });
    expect(row.serviceArea).toEqual(SQUARE);
  });

  it('finds the providers that have an area with { not: DbNull }, and only them', async () => {
    const rows = await prisma.providerProfile.findMany({
      where: { serviceArea: { not: Prisma.DbNull } },
      select: { id: true },
      orderBy: { id: 'asc' },
    });
    expect(rows.map((row) => row.id)).toEqual(['marsa-only', 'square-far']);
  });

  it('searches with the area of each provider, and the radius for the others', async () => {
    const result = await searchProviders({ lat: TUNIS.latitude, lng: TUNIS.longitude, radius: 10 });
    expect(result.items.map((item) => item.id).sort()).toEqual(['near-no-area', 'square-far']);
    expect(result.total).toBe(2);
  });
});
