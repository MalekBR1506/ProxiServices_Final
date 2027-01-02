import 'dotenv/config';

import bcrypt from 'bcryptjs';

import { PrismaClient, ProviderStatus, Role } from '../app/generated/prisma/client';
import { createDatabaseAdapter } from '../lib/db-settings';
import { delegations, findDelegation, GOVERNORATE_CODES } from './data/delegations';
import { createSampleBookings } from './data/sample-bookings';
import { placeOf } from '../lib/geo/governorates';
import { createSampleProviders, serviceTemplates } from './data/sample-providers';
import {
  createRegionalBookings,
  createRegionalProviders,
  regionalClients,
} from './data/sample-regional';
import { demoProviderHours, sampleProviderHours, type HoursRow } from './data/weekly-hours';

const url = process.env.DATABASE_URL;
if (!url) {
  throw new Error('DATABASE_URL is not set (see server/.env.example)');
}

const prisma = new PrismaClient({ adapter: createDatabaseAdapter(url) });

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
  await seedRegional(passwordHash, categoryIds);
  await seedWeeklyHours();
  await seedBookingsAndReviews();
  await seedRegionalBookings();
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
    update: { name: 'Amine Gharbi', phone: '+21622123456', role: Role.CLIENT },
    create: {
      name: 'Amine Gharbi',
      email: 'client@proxiservice.tn',
      phone: '+21622123456',
      passwordHash,
      role: Role.CLIENT,
    },
  });

  // The demo admin: validates the providers (M15). It has no provider profile.
  await prisma.user.upsert({
    where: { email: 'admin@proxiservice.tn' },
    update: { name: 'Admin ProxiService', phone: '+21620123456', role: Role.ADMIN },
    create: {
      name: 'Admin ProxiService',
      email: 'admin@proxiservice.tn',
      phone: '+21620123456',
      passwordHash,
      role: Role.ADMIN,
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
    area: benArous.name,
    governorate: GOVERNORATE_CODES[benArous.governorate],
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

// The area and the governorate of a sample provider, from its delegation (one of the list).
function areaOf(name: string) {
  const delegation = findDelegation(name);
  if (!delegation) throw new Error(`Unknown delegation "${name}" in sample providers`);
  return { area: delegation.name, governorate: GOVERNORATE_CODES[delegation.governorate] };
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
      ...areaOf(sample.delegation),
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

// The governorate and the area of a position, as the API derives them (lib/geo). Stops the seed when
// the position is not in the governorate the demo data expects.
function placeFor(point: { latitude: number; longitude: number }, expected: string, who: string) {
  const place = placeOf(point);
  if (place === null || place.governorate !== expected) {
    throw new Error(
      `${who}: the position is not in ${expected} (found ${place?.governorate ?? 'abroad'})`,
    );
  }
  return place;
}

// Providers and clients outside Greater Tunis (prisma/data/sample-regional.ts).
async function seedRegional(passwordHash: string, categoryIds: Map<string, string>) {
  const providers = createRegionalProviders();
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

    const { area, governorate } = placeFor(sample, sample.governorate, sample.email);
    const profile = {
      bio: sample.bio,
      phone: sample.phone,
      area,
      governorate,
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

  for (const client of regionalClients) {
    await prisma.user.upsert({
      where: { email: client.email },
      update: { name: client.name, phone: client.phone, role: Role.CLIENT },
      create: {
        id: client.id,
        name: client.name,
        email: client.email,
        phone: client.phone,
        passwordHash,
        role: Role.CLIENT,
      },
    });
  }

  console.log(
    `Seeded ${providers.length} providers with ${serviceCount} services and ${regionalClients.length} clients outside Greater Tunis`,
  );
}

// Bookings between the clients and the providers outside Greater Tunis, with the position of the job.
async function seedRegionalBookings() {
  const plans = createRegionalBookings();
  for (const plan of plans) {
    const client = await prisma.user.findUniqueOrThrow({ where: { id: plan.clientId } });
    const { area, governorate } = placeFor(plan, governorateOfClient(plan.clientId), plan.id);
    const fields = {
      clientId: client.id,
      providerId: plan.providerProfileId,
      serviceId: plan.serviceId,
      status: plan.status,
      address: plan.address,
      latitude: plan.latitude,
      longitude: plan.longitude,
      governorate,
      area,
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
        providerId: plan.providerProfileId,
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
  console.log(`Seeded ${plans.length} bookings and ${reviewCount} reviews outside Greater Tunis`);
}

function governorateOfClient(id: string): string {
  const client = regionalClients.find((candidate) => candidate.id === id);
  if (!client) throw new Error(`Unknown client ${id}`);
  return client.governorate;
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
