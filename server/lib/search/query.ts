import { z } from 'zod';

import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { haversineKm, type Point } from './distance';
import { defaultSort, lowestPriceMin, paginate, type Rankable, SORTS, sortProviders } from './sort';
import { escapeLike } from './text';

export const DEFAULT_RADIUS_KM = 10;

// One degree of latitude is about 111 km. Used to narrow the database query before the exact
// distance is computed.
const KM_PER_DEGREE = 111.2;

const text = (max: number) => z.string().trim().min(1, 'Must not be empty').max(max);

// Query parameters arrive as strings: only a plain number is accepted ("abc" and "" are refused).
const numberParam = (min: number, max: number) =>
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/, 'Must be a number')
    .transform(Number)
    .pipe(z.number().min(min, `Must be at least ${min}`).max(max, `Must be at most ${max}`));

export const providersQuerySchema = z.object({
  category: text(64).optional(), // category slug
  delegation: text(100).optional(), // plain string for now (exact match)
  // Trimmed; an empty q is ignored (it is not an error).
  q: z.string().trim().max(100).optional(),
  lat: numberParam(-90, 90).optional(),
  lng: numberParam(-180, 180).optional(),
  radius: numberParam(0.1, 100).optional(), // km
  sort: z.enum(SORTS).optional(),
  page: z
    .string()
    .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
    .transform(Number)
    .optional(),
});

export type ProvidersQuery = z.infer<typeof providersQuerySchema>;

// Rules that link several parameters. Checked only once every parameter is valid on its own,
// so a bad value never produces a second, confusing error.
export function checkQueryCombination(query: ProvidersQuery): Record<string, string> | null {
  const fields: Record<string, string> = {};
  const hasPoint = query.lat !== undefined && query.lng !== undefined;

  if (query.lat === undefined && query.lng !== undefined) {
    fields.lat = 'lat and lng must be sent together';
  }
  if (query.lng === undefined && query.lat !== undefined) {
    fields.lng = 'lat and lng must be sent together';
  }
  if (query.radius !== undefined && !hasPoint) {
    fields.radius = 'radius needs lat and lng';
  }
  if (query.sort === 'distance' && !hasPoint) {
    fields.sort = 'sort=distance needs lat and lng';
  }

  return Object.keys(fields).length > 0 ? fields : null;
}

const providerSelect = {
  id: true,
  bio: true,
  delegation: true,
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
function toItem({ user, services, ...provider }: ProviderRow) {
  return {
    id: provider.id,
    name: user.name,
    bio: provider.bio,
    delegation: provider.delegation,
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

  // Only providers with at least one service, then the filters.
  const where: Prisma.ProviderProfileWhereInput = {
    services: { some: {} },
    ...(query.category ? { categories: { some: { slug: query.category } } } : {}),
    ...(query.delegation ? { delegation: query.delegation } : {}),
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
  const sorted = sortProviders(candidates, query.sort ?? defaultSort(point !== null));
  const { items: pageItems, ...pagination } = paginate(sorted, query.page ?? 1);

  return {
    items: pageItems.map(({ item, distance }) =>
      distance === null ? item : { ...item, distanceKm: Math.round(distance * 10) / 10 },
    ),
    ...pagination,
  };
}
