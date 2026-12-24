// Fills the TEST database with 2,000 providers (and 300 clients) so that the load test
// (scripts/load-test.mjs) runs on a database that looks like a busy one. Run it with
// `npm run seed:load-test`. It only works on the database `proxiservice_review_test`: any other name
// is refused before anything is written, so it can never fill the database of `npm run dev`.
//
// The data is deterministic (a small seeded random generator) and the script can run again: it stops
// when the load providers are already there.
//
// It does NOT read server/.env (the development database): the settings come from server/.env.test,
// given by the npm script (`tsx --env-file=.env.test`).

import { PrismaMariaDb } from '@prisma/adapter-mariadb';
import bcrypt from 'bcryptjs';

import { PrismaClient, ProviderStatus, Role } from '../app/generated/prisma/client';
import { delegations } from './data/delegations';

const ALLOWED_DATABASE = 'proxiservice_review_test';
const PROVIDERS = 2000;
const CLIENTS = 300;
export const LOAD_PASSWORD = 'Load1234';
const PARALLEL = 8;

const url = process.env.DATABASE_URL;
if (!url)
  throw new Error('DATABASE_URL is not set: run `npm run seed:load-test` (it reads .env.test)');
const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ''));
if (name !== ALLOWED_DATABASE) {
  throw new Error(
    `Refusing to run: the database is "${name}", this script only fills "${ALLOWED_DATABASE}".`,
  );
}

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(url) });

const CATEGORIES = [
  { slug: 'plumbing', nameFr: 'Plomberie', nameAr: 'سباكة', nameEn: 'Plumbing', icon: 'water' },
  {
    slug: 'electricity',
    nameFr: 'Électricité',
    nameAr: 'كهرباء',
    nameEn: 'Electricity',
    icon: 'flash',
  },
  {
    slug: 'ac-repair',
    nameFr: 'Réparation de climatiseur',
    nameAr: 'إصلاح المكيفات',
    nameEn: 'AC repair',
    icon: 'snow',
  },
  { slug: 'carpentry', nameFr: 'Menuiserie', nameAr: 'نجارة', nameEn: 'Carpentry', icon: 'hammer' },
  {
    slug: 'painting',
    nameFr: 'Peinture',
    nameAr: 'دهان',
    nameEn: 'Painting',
    icon: 'color-palette',
  },
  { slug: 'cleaning', nameFr: 'Nettoyage', nameAr: 'تنظيف', nameEn: 'Cleaning', icon: 'sparkles' },
  {
    slug: 'locksmith',
    nameFr: 'Serrurerie',
    nameAr: 'حدادة وأقفال',
    nameEn: 'Locksmith',
    icon: 'key',
  },
  {
    slug: 'appliances',
    nameFr: 'Électroménager',
    nameAr: 'أجهزة منزلية',
    nameEn: 'Appliances',
    icon: 'tv',
  },
] as const;

const FIRST = [
  'Sami',
  'Amine',
  'Karim',
  'Youssef',
  'Nabil',
  'Mehdi',
  'Walid',
  'Hatem',
  'Slim',
  'Anis',
];
const LAST = [
  'Trabelsi',
  'Gharbi',
  'Ben Salah',
  'Mansouri',
  'Jebali',
  'Chaabane',
  'Hamdi',
  'Ayari',
  'Bouazizi',
  'Sassi',
];

// A tiny seeded random generator: the same data on every laptop.
function createRandom(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

async function inParallel<T>(items: T[], work: (item: T, index: number) => Promise<void>) {
  let next = 0;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let index = next++; index < items.length; index = next++)
        await work(items[index], index);
    }),
  );
}

async function main() {
  const existing = await prisma.user.count({ where: { email: { startsWith: 'load-provider-' } } });
  if (existing >= PROVIDERS) {
    console.log(`Already seeded: ${existing} load providers in ${ALLOWED_DATABASE}.`);
    return;
  }

  for (const { slug, ...data } of CATEGORIES) {
    await prisma.category.upsert({ where: { slug }, update: data, create: { slug, ...data } });
  }
  const categories = await prisma.category.findMany({ select: { id: true, slug: true } });
  const random = createRandom(32);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const passwordHash = await bcrypt.hash(LOAD_PASSWORD, 10);

  const clients = Array.from({ length: CLIENTS }, (_, index) => ({
    name: `${pick(FIRST)} ${pick(LAST)}`,
    email: `load-client-${String(index + 1).padStart(4, '0')}@load.test`,
    phone: '+21622123456',
    passwordHash,
    role: Role.CLIENT,
  }));
  await prisma.user.createMany({ data: clients, skipDuplicates: true });

  const indexes = Array.from({ length: PROVIDERS }, (_, index) => index);
  await inParallel(indexes, async (index) => {
    const number = String(index + 1).padStart(4, '0');
    const delegation = delegations[index % delegations.length];
    const own = [categories[index % categories.length]];
    if (random() < 0.4) own.push(pick(categories));
    const main = own[0];
    const reviews = Math.floor(random() * 40);

    const existingUser = await prisma.user.findUnique({
      where: { email: `load-provider-${number}@load.test` },
      select: { id: true },
    });
    if (existingUser) return;

    await prisma.user.create({
      data: {
        name: `${pick(FIRST)} ${pick(LAST)}`,
        email: `load-provider-${number}@load.test`,
        phone: '+21698765432',
        passwordHash,
        role: Role.PROVIDER,
        providerProfile: {
          create: {
            bio: `Artisan de ${delegation.name} avec ${Math.floor(random() * 20) + 1} ans d’expérience.`,
            phone: '+21698765432',
            delegation: delegation.name,
            latitude: delegation.latitude + (random() - 0.5) * 0.04,
            longitude: delegation.longitude + (random() - 0.5) * 0.04,
            ratingAvg: reviews === 0 ? 0 : Math.round((3 + random() * 2) * 10) / 10,
            ratingCount: reviews,
            status: ProviderStatus.APPROVED,
            categories: {
              connect: [...new Set(own.map((category) => category.id))].map((id) => ({ id })),
            },
            services: {
              create: Array.from({ length: 2 + Math.floor(random() * 2) }, (_, serviceIndex) => ({
                categoryId: main.id,
                title: `Service ${serviceIndex + 1} (${main.slug})`,
                description: 'Intervention à domicile, devis gratuit.',
                priceMin: 20 + Math.floor(random() * 60),
                priceMax: 90 + Math.floor(random() * 200),
                durationMin: 60,
              })),
            },
          },
        },
      },
    });
    if ((index + 1) % 250 === 0) console.log(`  ${index + 1} providers`);
  });

  const total = await prisma.providerProfile.count();
  console.log(
    `Done: ${total} provider profiles in ${ALLOWED_DATABASE}. Password of every load account: ${LOAD_PASSWORD}`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
