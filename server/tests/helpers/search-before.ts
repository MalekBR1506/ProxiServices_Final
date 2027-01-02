import type { Prisma } from '@/app/generated/prisma/client';
import { haversineKm, type Point } from '@/lib/search/distance';
import { listedWhere } from '@/lib/search/listed';
import type { ProvidersQuery } from '@/lib/search/params';
import { DEFAULT_RADIUS_KM, providerSelect, toItem } from '@/lib/search/query';
import {
  defaultSort,
  lowestPriceMin,
  paginate,
  platformPrior,
  type Rankable,
  sortProviders,
} from '@/lib/search/sort';
import { escapeLike } from '@/lib/search/text';

// The search AS IT WAS before R32 (lib/search/query.ts on develop, 2 January 2027): every listed
// provider of the filters with all its columns, then the distance, the sort and the page in
// JavaScript. Kept here, frozen, so the tests can check that the new search (database paging, light
// columns first) gives exactly the same answer. Only `prisma` became a parameter. Do not "improve" it.

type FindMany = (args: {
  where: Prisma.ProviderProfileWhereInput;
  select: typeof providerSelect;
}) => Promise<unknown[]>;
export type SearchDatabase = { providerProfile: { findMany: FindMany } };

const KM_PER_DEGREE = 111.2;

function boundingBox(point: Point, radiusKm: number): Prisma.ProviderProfileWhereInput {
  const dLat = radiusKm / KM_PER_DEGREE;
  const dLon =
    radiusKm / (KM_PER_DEGREE * Math.max(Math.cos((point.latitude * Math.PI) / 180), 0.01));

  return {
    latitude: { gte: point.latitude - dLat, lte: point.latitude + dLat },
    longitude: { gte: point.longitude - dLon, lte: point.longitude + dLon },
  };
}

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

type Row = Parameters<typeof toItem>[0];
type Candidate = Rankable & { item: ReturnType<typeof toItem> };

export async function searchProvidersBefore(db: SearchDatabase, query: ProvidersQuery) {
  const point =
    query.lat !== undefined && query.lng !== undefined
      ? { latitude: query.lat, longitude: query.lng }
      : null;
  const radiusKm = query.radius ?? DEFAULT_RADIUS_KM;

  const where: Prisma.ProviderProfileWhereInput = {
    ...listedWhere,
    ...(query.category ? { categories: { some: { slug: query.category } } } : {}),
    ...(query.governorate ? { governorate: query.governorate } : {}),
    ...(query.area || query.delegation ? { area: query.area ?? query.delegation } : {}),
    ...(query.q ? textSearch(query.q) : {}),
    ...(point ? boundingBox(point, radiusKm) : {}),
  };
  const providers = (await db.providerProfile.findMany({ where, select: providerSelect })) as Row[];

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
    if (item.latitude === null || item.longitude === null) {
      return [];
    }
    const distance = haversineKm(point, { latitude: item.latitude, longitude: item.longitude });
    return distance <= radiusKm ? [{ ...candidate, distance }] : [];
  });

  const sort = query.sort ?? defaultSort(point !== null);
  const sorted = sortProviders(candidates, sort, { priorMean: platformPrior(candidates) });
  const { items: pageItems, ...pagination } = paginate(sorted, query.page ?? 1);

  return {
    items: pageItems.map((candidate) => {
      const { item, distance } = candidate;
      const withDistance =
        distance === null ? item : { ...item, distanceKm: Math.round(distance * 10) / 10 };
      return 'reasons' in candidate
        ? { ...withDistance, reasons: candidate.reasons }
        : withDistance;
    }),
    ...pagination,
  };
}
