import 'dotenv/config';

import { PrismaMariaDb } from '@prisma/adapter-mariadb';

import bcrypt from 'bcryptjs';

import { PrismaClient, Role } from '../app/generated/prisma/client';
import { delegations } from './data/delegations';
import { createSampleProviders, serviceTemplates } from './data/sample-providers';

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

  const categoryRows = await prisma.category.findMany({ select: { id: true, slug: true } });
  const categoryIds = new Map(categoryRows.map((row) => [row.slug, row.id]));

  // Hashed once and reused for every demo account.
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, BCRYPT_COST);

  await seedDemoAccounts(passwordHash, categoryIds);
  await seedSampleProviders(passwordHash, categoryIds);
}

const DEMO_PASSWORD = 'Demo1234';
const BCRYPT_COST = 10;

function categoryId(categoryIds: Map<string, string>, slug: string): string {
  const id = categoryIds.get(slug);
  if (!id) {
    throw new Error(`Category "${slug}" is missing: seed the categories first`);
  }
  return id;
}

async function seedDemoAccounts(passwordHash: string, categoryIds: Map<string, string>) {
  const benArous = delegations.find((d) => d.name === 'Ben Arous');
  if (!benArous) {
    throw new Error('Ben Arous is missing from prisma/data/delegations.ts');
  }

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
  const demoCategories = [
    { slug: 'plumbing', templates: [0, 1] },
    { slug: 'electricity', templates: [0] },
  ] as const;
  const demoCategoryIds = demoCategories.map(({ slug }) => ({ id: categoryId(categoryIds, slug) }));

  const providerProfile = await prisma.providerProfile.upsert({
    where: { userId: provider.id },
    update: { ...profile, categories: { set: demoCategoryIds } },
    create: { userId: provider.id, ...profile, categories: { connect: demoCategoryIds } },
  });

  // Fixed ids, so running the seed again updates these services and creates no duplicates.
  let serviceNumber = 0;
  for (const { slug, templates } of demoCategories) {
    for (const templateIndex of templates) {
      serviceNumber += 1;
      const data = {
        providerId: providerProfile.id,
        categoryId: categoryId(categoryIds, slug),
        ...serviceTemplates[slug][templateIndex],
      };
      await prisma.service.upsert({
        where: { id: `seed-service-demo-${serviceNumber}` },
        update: data,
        create: { id: `seed-service-demo-${serviceNumber}`, ...data },
      });
    }
  }

  console.log('Seeded demo accounts: client@proxiservice.tn, provider@proxiservice.tn');
}

async function seedSampleProviders(passwordHash: string, categoryIds: Map<string, string>) {
  const providers = createSampleProviders();
  let serviceCount = 0;

  for (const sample of providers) {
    const user = await prisma.user.upsert({
      where: { email: sample.email },
      update: { name: sample.name, phone: sample.phone, role: Role.PROVIDER },
      create: {
        id: sample.id,
        name: sample.name,
        email: sample.email,
        phone: sample.phone,
        passwordHash,
        role: Role.PROVIDER,
      },
    });

    const profile = {
      bio: sample.bio,
      phone: sample.phone,
      delegation: sample.delegation,
      latitude: sample.latitude,
      longitude: sample.longitude,
    };
    const sampleCategoryIds = sample.categorySlugs.map((slug) => ({
      id: categoryId(categoryIds, slug),
    }));
    const providerProfile = await prisma.providerProfile.upsert({
      where: { userId: user.id },
      update: { ...profile, categories: { set: sampleCategoryIds } },
      create: {
        id: sample.profileId,
        userId: user.id,
        ...profile,
        categories: { connect: sampleCategoryIds },
      },
    });

    for (const { id, categorySlug, ...service } of sample.services) {
      const data = {
        providerId: providerProfile.id,
        categoryId: categoryId(categoryIds, categorySlug),
        ...service,
      };
      await prisma.service.upsert({ where: { id }, update: data, create: { id, ...data } });
      serviceCount += 1;
    }
  }

  console.log(`Seeded ${providers.length} sample providers with ${serviceCount} services`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
