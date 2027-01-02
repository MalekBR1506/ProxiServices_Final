import 'dotenv/config';

import bcrypt from 'bcryptjs';

import { PrismaClient, ProviderStatus, Role } from '../app/generated/prisma/client';
import { createDatabaseAdapter } from '../lib/db-settings';
import { delegations } from './data/delegations';
import { createSampleBookings } from './data/sample-bookings';
import { createSampleProviders, serviceTemplates } from './data/sample-providers';
import { demoProviderHours, sampleProviderHours, type HoursRow } from './data/weekly-hours';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set (see server/.env.example)');
}

const prisma = new PrismaClient({ adapter: createDatabaseAdapter(url) });

// The demo accounts and the sample providers have a verified email, so they can log in without a
// verification code. A user who registers through the app starts unverified.
const EMAIL_VERIFIED_AT = new Date();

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
  await seedWeeklyHours();
  await seedBookingsAndReviews();
  await updateProviderRatings();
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
    update: {
      name: 'Amine Gharbi',
      phone: '+21622123456',
      role: Role.CLIENT,
      emailVerifiedAt: EMAIL_VERIFIED_AT,
    },
    create: {
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      passwordHash,
      role: Role.CLIENT,
      emailVerifiedAt: EMAIL_VERIFIED_AT,
    },
  });

  // The demo admin: validates the providers (M15). It has no provider profile.
  await prisma.user.upsert({
    where: { email: 'admin@proxiservice.tn' },
    update: {
      name: 'Admin ProxiService',
      phone: '+21620123456',
      role: Role.ADMIN,
      emailVerifiedAt: EMAIL_VERIFIED_AT,
    },
    create: {
      name: 'Admin ProxiService',
      email: 'admin@proxiservice.tn',
      phone: '+21620123456',
      passwordHash,
      role: Role.ADMIN,
      emailVerifiedAt: EMAIL_VERIFIED_AT,
    },
  });

  const provider = await prisma.user.upsert({
    where: { email: 'provider@proxiservice.tn' },
    update: {
      name: 'Sami Trabelsi',
      phone: '+21698765432',
      role: Role.PROVIDER,
      emailVerifiedAt: EMAIL_VERIFIED_AT,
    },
    create: {
      name: 'Sami Trabelsi',
      email: 'provider@proxiservice.tn',
      phone: '+21698765432',
      passwordHash,
      role: Role.PROVIDER,
      emailVerifiedAt: EMAIL_VERIFIED_AT,
    },
  });

  const profile = {
    bio: 'Plombier et électricien avec 10 ans d’expérience à Ben Arous et dans le Grand Tunis.',
    phone: '+21698765432',
    delegation: benArous.name,
    latitude: benArous.latitude,
    longitude: benArous.longitude,
    // The demo data is already validated: a new provider would start PENDING and not be listed.
    status: ProviderStatus.APPROVED,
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

  console.log(
    'Seeded demo accounts: client@proxiservice.tn, provider@proxiservice.tn, admin@proxiservice.tn',
  );
}

async function seedSampleProviders(passwordHash: string, categoryIds: Map<string, string>) {
  const providers = createSampleProviders();
  let serviceCount = 0;

  for (const sample of providers) {
    const user = await prisma.user.upsert({
      where: { email: sample.email },
      update: {
        name: sample.name,
        phone: sample.phone,
        role: Role.PROVIDER,
        emailVerifiedAt: EMAIL_VERIFIED_AT,
      },
      create: {
        id: sample.id,
        name: sample.name,
        email: sample.email,
        phone: sample.phone,
        passwordHash,
        role: Role.PROVIDER,
        emailVerifiedAt: EMAIL_VERIFIED_AT,
      },
    });

    const profile = {
      bio: sample.bio,
      phone: sample.phone,
      delegation: sample.delegation,
      latitude: sample.latitude,
      longitude: sample.longitude,
      status: ProviderStatus.APPROVED,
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

// Weekly hours for the demo provider and the sample providers (their slots come from these hours).
// A provider that already has hours is left alone, so running the seed again never overwrites hours
// that someone edited.
async function seedWeeklyHours() {
  const profiles = await prisma.providerProfile.findMany({
    select: { id: true, user: { select: { email: true } } },
    orderBy: { id: 'asc' },
  });
  let seeded = 0;
  for (const profile of profiles) {
    const sample = /^seed-profile-(\d+)$/.exec(profile.id);
    let rows: HoursRow[] = [];
    if (profile.user.email === 'provider@proxiservice.tn') rows = demoProviderHours();
    else if (sample) rows = sampleProviderHours(Number(sample[1]));
    if (rows.length === 0) continue;
    if ((await prisma.weeklyAvailability.count({ where: { providerId: profile.id } })) > 0)
      continue;
    await prisma.weeklyAvailability.createMany({
      data: rows.map((row) => ({ providerId: profile.id, ...row })),
    });
    seeded += 1;
  }
  console.log(`Seeded weekly hours for ${seeded} providers`);
}

async function seedBookingsAndReviews() {
  const client = await prisma.user.findUniqueOrThrow({
    where: { email: 'client@proxiservice.tn' },
  });
  const demoProfile = await prisma.providerProfile.findFirstOrThrow({
    where: { user: { email: 'provider@proxiservice.tn' } },
  });

  const plans = createSampleBookings();
  for (const plan of plans) {
    const providerId =
      plan.providerNumber === null
        ? demoProfile.id
        : `seed-profile-${String(plan.providerNumber).padStart(2, '0')}`;

    // The service must belong to the provider of the booking.
    const service = await prisma.service.findUniqueOrThrow({ where: { id: plan.serviceId } });
    if (service.providerId !== providerId) {
      throw new Error(`Service ${plan.serviceId} does not belong to provider ${providerId}`);
    }

    // Dates are only set on create: running the seed again keeps the existing dates.
    const fields = {
      clientId: client.id,
      providerId,
      serviceId: plan.serviceId,
      status: plan.status,
      address: plan.address,
      description: plan.description,
    };
    await prisma.booking.upsert({
      where: { id: plan.id },
      update: fields,
      create: {
        id: plan.id,
        ...fields,
        scheduledAt: plan.scheduledAt,
        createdAt: plan.createdAt,
        acceptedAt: plan.acceptedAt,
        startedAt: plan.startedAt,
        completedAt: plan.completedAt,
      },
    });

    if (plan.review) {
      const review = {
        bookingId: plan.id,
        clientId: client.id,
        providerId,
        rating: plan.review.rating,
        comment: plan.review.comment,
      };
      await prisma.review.upsert({
        where: { id: plan.review.id },
        update: review,
        create: { id: plan.review.id, ...review, createdAt: plan.review.createdAt },
      });
    }
  }

  const reviewCount = plans.filter((plan) => plan.review).length;
  console.log(`Seeded ${plans.length} bookings and ${reviewCount} reviews`);
}

// Recompute ratingAvg and ratingCount for every provider from the reviews in the database.
async function updateProviderRatings() {
  const grouped = await prisma.review.groupBy({
    by: ['providerId'],
    _avg: { rating: true },
    _count: { rating: true },
  });

  await prisma.providerProfile.updateMany({
    where: { id: { notIn: grouped.map((row) => row.providerId) } },
    data: { ratingAvg: 0, ratingCount: 0 },
  });
  for (const row of grouped) {
    await prisma.providerProfile.update({
      where: { id: row.providerId },
      data: {
        ratingAvg: Math.round((row._avg.rating ?? 0) * 100) / 100,
        ratingCount: row._count.rating,
      },
    });
  }

  console.log(`Updated ratings of ${grouped.length} providers`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
