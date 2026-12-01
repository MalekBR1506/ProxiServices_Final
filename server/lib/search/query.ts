import { z } from 'zod';

import type { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

import { haversineKm, type Point } from './distance';

const SORTS = ['distance', 'rating', 'price'] as const;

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
  q: text(100).optional(),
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

export async function searchProviders(query: ProvidersQuery) {
  const point =
    query.lat !== undefined && query.lng !== undefined
      ? { latitude: query.lat, longitude: query.lng }
      : null;
  const radiusKm = query.radius ?? DEFAULT_RADIUS_KM;

  // Only providers with at least one service. q, sort and page come in the next steps.
  const where: Prisma.ProviderProfileWhereInput = {
    services: { some: {} },
    ...(query.category ? { categories: { some: { slug: query.category } } } : {}),
    ...(query.delegation ? { delegation: query.delegation } : {}),
    ...(point ? boundingBox(point, radiusKm) : {}),
  };
  const orderBy = [{ ratingAvg: 'desc' }, { ratingCount: 'desc' }, { id: 'asc' }] as const;

  if (!point) {
    const [providers, total] = await Promise.all([
      prisma.providerProfile.findMany({ where, select: providerSelect, orderBy: [...orderBy] }),
      prisma.providerProfile.count({ where }),
    ]);
    return { items: providers.map(toItem), total };
  }

  // With a point: exact distance, keep the providers within the radius, nearest first.
  const providers = await prisma.providerProfile.findMany({
    where,
    select: providerSelect,
    orderBy: [...orderBy],
  });
  const items = providers
    .flatMap((provider) => {
      if (provider.latitude === null || provider.longitude === null) {
        return [];
      }
      const distance = haversineKm(point, {
        latitude: provider.latitude,
        longitude: provider.longitude,
      });
      return distance <= radiusKm ? [{ ...toItem(provider), distance }] : [];
    })
    .sort((a, b) => a.distance - b.distance)
    .map(({ distance, ...item }) => ({ ...item, distanceKm: Math.round(distance * 10) / 10 }));

  return { items, total: items.length };
}
