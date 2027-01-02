import { Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { parseServiceArea } from '@/lib/validation/service-area';

import type { Point } from './distance';
import { reachKm } from './geo';
import { listedWhere } from './listed';
import type { RankingReason } from './ranking';
import type { ProvidersQuery } from './params';
import {
  defaultSort,
  lowestPriceMin,
  PAGE_SIZE,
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

// The price filter of R26, written for the database so the paging of sort=rating stays in it. The
// "from" price of a provider is the lowest priceMin of its services (what the app shows, and what
// sort=price uses): it is at least `min` when no service costs less, and at most `max` when one service
// costs `max` or less. A provider with no price at all is left out as soon as a price is asked.
export function priceWhere(
  min: number | undefined,
  max: number | undefined,
): Prisma.ProviderProfileWhereInput[] {
  if (min === undefined && max === undefined) return [];
  const conditions: Prisma.ProviderProfileWhereInput[] = [
    { services: { some: { priceMin: max === undefined ? { not: null } : { lte: max } } } },
  ];
  if (min !== undefined) conditions.push({ services: { none: { priceMin: { lt: min } } } });
  return conditions;
}

// The columns that the filter and the sort need: the position, the rating and the lowest price. The
// texts, the categories and the services are only read for the providers of the page.
const rankSelect = {
  id: true,
  latitude: true,
  longitude: true,
  serviceArea: true,
  ratingAvg: true,
  ratingCount: true,
  services: { select: { priceMin: true } },
} satisfies Prisma.ProviderProfileSelect;

// The order of sort=rating (byRating in sort.ts) written for the database: best rating, most reviews,
// then id. The ids are cuids or seed ids (lowercase letters, digits and "-"), which the collation of
// the column (utf8mb4_unicode_ci) orders like JavaScript does.
const RATING_ORDER = [
  { ratingAvg: 'desc' },
  { ratingCount: 'desc' },
  { id: 'asc' },
] satisfies Prisma.ProviderProfileOrderByWithRelationInput[];

// One provider of the answer: `distanceKm` when a point was sent, `reasons` with sort=best.
type Item = ReturnType<typeof toItem>;
type ItemWithDistance = Item | (Item & { distanceKm: number });
export type SearchItem = ItemWithDistance | (ItemWithDistance & { reasons: RankingReason[] });

export type SearchResult = {
  items: SearchItem[];
  page: number;
  total: number;
  hasMore: boolean;
};

function withDistance(item: Item, distance: number | null): ItemWithDistance {
  return distance === null ? item : { ...item, distanceKm: Math.round(distance * 10) / 10 };
}

// `AND` only when there is something in it, so a search without these filters sends the same query.
function andWhere(
  conditions: Prisma.ProviderProfileWhereInput[],
): Prisma.ProviderProfileWhereInput {
  return conditions.length === 0 ? {} : { AND: conditions };
}

export async function searchProviders(query: ProvidersQuery): Promise<SearchResult> {
  const point =
    query.lat !== undefined && query.lng !== undefined
      ? { latitude: query.lat, longitude: query.lng }
      : null;
  const radiusKm = query.radius ?? DEFAULT_RADIUS_KM;
  const page = query.page ?? 1;

  // Only the providers that are listed (listed.ts), then the filters.
  const where: Prisma.ProviderProfileWhereInput = {
    ...listedWhere,
    ...(query.category ? { categories: { some: { slug: query.category } } } : {}),
    ...(query.governorate ? { governorate: query.governorate } : {}),
    // `area` is the new name of the old `delegation` filter (an exact match on the area).
    ...(query.area || query.delegation ? { area: query.area ?? query.delegation } : {}),
    ...(query.q ? textSearch(query.q) : {}),
    ...(query.minRating !== undefined ? { ratingAvg: { gte: query.minRating } } : {}),
    // With a point: the providers whose base is in the box of the radius, and every provider that has
    // a service area (R15): whether the point is in its area is checked below (lib/search/geo.ts).
    // Then the price range (R26).
    ...andWhere([
      ...(point
        ? [{ OR: [boundingBox(point, radiusKm), { serviceArea: { not: Prisma.DbNull } }] }]
        : []),
      ...priceWhere(query.priceMin, query.priceMax),
    ]),
  };
  const sort = query.sort ?? defaultSort(point !== null);

  // Without a point, sort=rating is an order of columns: the database sorts and gives one page. The
  // total is the number of ids that match (one light column, not the texts and services of everyone).
  if (!point && sort === 'rating') {
    const [rows, ids] = await Promise.all([
      prisma.providerProfile.findMany({
        where,
        select: providerSelect,
        orderBy: RATING_ORDER,
        skip: (page - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
      }),
      prisma.providerProfile.findMany({ where, select: { id: true } }),
    ]);
    const total = ids.length;
    return { items: rows.map(toItem), page, total, hasMore: page * PAGE_SIZE < total };
  }

  // Otherwise the order needs every candidate: the exact distance (the box is a square, the radius a
  // circle), the lowest price of the services, or the score of sort=best with the average rating of the
  // providers found. So the light columns of every candidate, then the full rows of one page only.
  // No limit on the number of candidates: it would change the order and the totals.
  const rows = await prisma.providerProfile.findMany({ where, select: rankSelect });

  // 1. Filter (and measure the distance when there is a point).
  const candidates = rows.flatMap((row): Rankable[] => {
    const candidate = {
      id: row.id,
      ratingAvg: row.ratingAvg,
      ratingCount: row.ratingCount,
      lowestPriceMin: lowestPriceMin(
        row.services.map((service) => ({ priceMin: service.priceMin?.toNumber() ?? null })),
      ),
    };

    if (!point) {
      return [{ ...candidate, distance: null }];
    }
    // With a service area the point must be in it; without one, the base must be within the radius
    // (a provider without a base position and without an area is left out).
    const distance = reachKm(
      point,
      {
        latitude: row.latitude,
        longitude: row.longitude,
        serviceArea: parseServiceArea(row.serviceArea),
      },
      radiusKm,
    );
    return distance === null ? [] : [{ ...candidate, distance }];
  });

  // 2. Sort, 3. paginate.
  // The prior of the rating (sort=best) is the average of the providers found.
  const sorted: (Rankable & { reasons?: RankingReason[] })[] = sortProviders(candidates, sort, {
    priorMean: platformPrior(candidates),
  });
  const { items: pageCandidates, ...pagination } = paginate(sorted, page);

  // 4. The full rows of the page, put back in the order of the page. `where` is asked again, so a
  // provider that stopped being listed in between is never shown.
  const details =
    pageCandidates.length === 0
      ? []
      : await prisma.providerProfile.findMany({
          where: { ...where, id: { in: pageCandidates.map((candidate) => candidate.id) } },
          select: providerSelect,
        });
  const byId = new Map(details.map((row) => [row.id, toItem(row)]));

  return {
    items: pageCandidates.flatMap((candidate): SearchItem[] => {
      const item = byId.get(candidate.id);
      if (!item) return [];
      const shown = withDistance(item, candidate.distance);
      // With sort=best each provider says why it is there: the app shows it as a short label.
      return candidate.reasons === undefined ? [shown] : [{ ...shown, reasons: candidate.reasons }];
    }),
    ...pagination,
  };
}
