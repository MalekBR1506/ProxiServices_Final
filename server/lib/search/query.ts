import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { haversineKm, type Point } from './distance';
import { listedWhere } from './listed';
import type { ProvidersQuery } from './params';
import {
  defaultSort,
  lowestPriceMin,
  paginate,
  platformPrior,
  type Rankable,
  sortProviders,
} from './sort';
import { escapeLike } from './text';

export const DEFAULT_RADIUS_KM = 10;

// One degree of latitude is about 111 km. Used to narrow the database query before the exact
// distance is computed.
const KM_PER_DEGREE = 111.2;

export const providerSelect = {
  id: true,
  bio: true,
  area: true,
  governorate: true,
  latitude: true,
  longitude: true,
  ratingAvg: true,
  ratingCount: true,
  user: { select: { name: true } },
  categories: {
    select: { slug: true, nameFr: true, nameAr: true, nameEn: true, icon: true },
    orderBy: { nameFr: 'asc' },
  },
  services: {
    select: { id: true, title: true, priceMin: true, priceMax: true, durationMin: true },
    orderBy: { title: 'asc' },
  },
} satisfies Prisma.ProviderProfileSelect;

type ProviderRow = Prisma.ProviderProfileGetPayload<{ select: typeof providerSelect }>;

// Only the fields listed in providerSelect leave the server: no email, phone or password hash.
export function toItem({ user, services, ...provider }: ProviderRow) {
  return {
    id: provider.id,
    name: user.name,
    bio: provider.bio,
    // Derived from the position (lib/geo, approximate near a border); null before a position is set.
    governorate: provider.governorate,
    area: provider.area,
    // The old field, kept for the apps until they read `area`: the same value, '' when unknown.
    delegation: provider.area ?? '',
    latitude: provider.latitude,
    longitude: provider.longitude,
    ratingAvg: provider.ratingAvg,
    ratingCount: provider.ratingCount,
    categories: provider.categories,
    services: services.map((service) => ({
      id: service.id,
      title: service.title,
      priceMin: service.priceMin?.toNumber() ?? null,
      priceMax: service.priceMax?.toNumber() ?? null,
      durationMin: service.durationMin,
    })),
  };
}

// A square around the point that contains the whole circle: it only narrows the database query.
// Providers without coordinates never match it.
function boundingBox(point: Point, radiusKm: number): Prisma.ProviderProfileWhereInput {
  const dLat = radiusKm / KM_PER_DEGREE;
  const dLon =
    radiusKm / (KM_PER_DEGREE * Math.max(Math.cos((point.latitude * Math.PI) / 180), 0.01));

  return {
    latitude: { gte: point.latitude - dLat, lte: point.latitude + dLat },
    longitude: { gte: point.longitude - dLon, lte: point.longitude + dLon },
  };
}

// Text search: the provider's name, its bio, the title of one of its services or the name of one
// of its categories (French, Arabic or English).
// `contains` becomes SQL LIKE. On MariaDB the comparison ignores case and accents because the
// columns use the utf8mb4_unicode_ci collation (Prisma's `mode: 'insensitive'` is not needed and is
// not available for MySQL/MariaDB).
// `%` and `_` in q are escaped first (Prisma does not do it), so they are matched as plain text.
function textSearch(q: string): Prisma.ProviderProfileWhereInput {
  const contains = escapeLike(q);
  return {
    OR: [
      { user: { name: { contains } } },
      { bio: { contains } },
      { services: { some: { title: { contains } } } },
      {
        categories: {
          some: {
            OR: [{ nameFr: { contains } }, { nameAr: { contains } }, { nameEn: { contains } }],
          },
        },
      },
    ],
  };
}

type Candidate = Rankable & { item: ReturnType<typeof toItem> };

export async function searchProviders(query: ProvidersQuery) {
  const point =
    query.lat !== undefined && query.lng !== undefined
      ? { latitude: query.lat, longitude: query.lng }
      : null;
  const radiusKm = query.radius ?? DEFAULT_RADIUS_KM;

  // Only the providers that are listed (listed.ts), then the filters.
  const where: Prisma.ProviderProfileWhereInput = {
    ...listedWhere,
    ...(query.category ? { categories: { some: { slug: query.category } } } : {}),
    ...(query.governorate ? { governorate: query.governorate } : {}),
    // `area` is the new name of the old `delegation` filter (an exact match on the area).
    ...(query.area || query.delegation ? { area: query.area ?? query.delegation } : {}),
    ...(query.q ? textSearch(query.q) : {}),
    ...(point ? boundingBox(point, radiusKm) : {}),
  };
  const providers = await prisma.providerProfile.findMany({ where, select: providerSelect });

  // 1. Filter (and measure the distance when there is a point).
  const candidates = providers.flatMap((provider): Candidate[] => {
    const item = toItem(provider);
    const candidate = {
      item,
      id: item.id,
      ratingAvg: item.ratingAvg,
      ratingCount: item.ratingCount,
      lowestPriceMin: lowestPriceMin(item.services),
    };

    if (!point) {
      return [{ ...candidate, distance: null }];
    }
    // Providers without coordinates are left out when a point is given.
    if (item.latitude === null || item.longitude === null) {
      return [];
    }
    const distance = haversineKm(point, { latitude: item.latitude, longitude: item.longitude });
    return distance <= radiusKm ? [{ ...candidate, distance }] : [];
  });

  // 2. Sort, 3. paginate.
  const sort = query.sort ?? defaultSort(point !== null);
  // The prior of the rating (sort=best) is the average of the providers found.
  const sorted = sortProviders(candidates, sort, { priorMean: platformPrior(candidates) });
  const { items: pageItems, ...pagination } = paginate(sorted, query.page ?? 1);

  return {
    items: pageItems.map((candidate) => {
      const { item, distance } = candidate;
      const withDistance =
        distance === null ? item : { ...item, distanceKm: Math.round(distance * 10) / 10 };
      // With sort=best each provider says why it is there: the app shows it as a short label.
      return 'reasons' in candidate
        ? { ...withDistance, reasons: candidate.reasons }
        : withDistance;
    }),
    ...pagination,
  };
}
