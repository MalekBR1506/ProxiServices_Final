import 'dotenv/config';

import { PrismaMariaDb } from '@prisma/adapter-mariadb';

import bcrypt from 'bcryptjs';

import { PrismaClient, Role } from '../app/generated/prisma/client';
import { delegations } from './data/delegations';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set (see server/.env.example)');
}

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(url) });

const categories = [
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
];

async function main() {
  console.log(`Loaded ${delegations.length} delegations`);

  for (const { slug, ...data } of categories) {
    await prisma.category.upsert({
      where: { slug },
      update: data,
      create: { slug, ...data },
    });
  }
  console.log(`Seeded ${categories.length} categories`);

  await seedDemoAccounts();
}

const DEMO_PASSWORD = 'Demo1234';
const BCRYPT_COST = 10;

async function seedDemoAccounts() {
  const benArous = delegations.find((d) => d.name === 'Ben Arous');
  if (!benArous) {
    throw new Error('Ben Arous is missing from prisma/data/delegations.ts');
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST);

  // The hash is only set on create, so running the seed again keeps the same password hash.
  await prisma.user.upsert({
    where: { email: 'client@proxiservice.tn' },
    update: { name: 'Amine Gharbi', phone: '+21622123456', role: Role.CLIENT },
    create: {
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      passwordHash,
      role: Role.CLIENT,
    },
  });

  const provider = await prisma.user.upsert({
    where: { email: 'provider@proxiservice.tn' },
    update: { name: 'Sami Trabelsi', phone: '+21698765432', role: Role.PROVIDER },
    create: {
      name: 'Sami Trabelsi',
      email: 'provider@proxiservice.tn',
      phone: '+21698765432',
      passwordHash,
      role: Role.PROVIDER,
    },
  });

  const profile = {
    bio: 'Plombier et électricien avec 10 ans d’expérience à Ben Arous et dans le Grand Tunis.',
    phone: '+21698765432',
    delegation: benArous.name,
    latitude: benArous.latitude,
    longitude: benArous.longitude,
  };
  await prisma.providerProfile.upsert({
    where: { userId: provider.id },
    update: profile,
    create: { userId: provider.id, ...profile },
  });

  console.log('Seeded demo accounts: client@proxiservice.tn, provider@proxiservice.tn');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
