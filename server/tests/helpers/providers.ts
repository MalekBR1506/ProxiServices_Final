// Fixtures of the provider and search tests (no database). They build the rows that
// `prisma.providerProfile.findMany` returns for `providerSelect` (lib/search/query.ts), with the
// prices as Prisma returns them (an object with `toNumber`), and a small fake of `findMany` that
// applies the `where` of the search to a list of rows.
//
//   vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany: vi.fn() } } }));
//   findMany.mockImplementation(fakeFindMany([createProvider({ area: 'La Marsa' })]));

import { Prisma } from '@/app/generated/prisma/client';

export type ProviderStatus = 'PENDING' | 'APPROVED' | 'SUSPENDED';

type Decimal = { toNumber: () => number };

export type ServiceRow = {
  id: string;
  title: string;
  priceMin: Decimal | null;
  priceMax: Decimal | null;
  durationMin: number | null;
};

export type CategoryRow = {
  slug: string;
  nameFr: string;
  nameAr: string;
  nameEn: string;
  icon: string;
};

export type ProviderRow = {
  id: string;
  bio: string | null;
  area: string | null;
  governorate: string | null;
  latitude: number | null;
  longitude: number | null;
  // The service area (R15): the JSON of the column, or null.
  serviceArea: unknown;
  ratingAvg: number;
  ratingCount: number;
  user: { name: string };
  categories: CategoryRow[];
  services: ServiceRow[];
  status: ProviderStatus;
};

let counter = 0;

// Call it in beforeEach so the ids start again at 1 and a test never depends on the others.
export function resetFixtures(): void {
  counter = 0;
}

const decimal = (value: number): Decimal => ({ toNumber: () => value });

export type CreateServiceOptions = Readonly<{
  id?: string;
  title?: string;
  priceMin?: number | null;
  priceMax?: number | null;
  durationMin?: number | null;
}>;

export function createService(options: CreateServiceOptions = {}): ServiceRow {
  counter += 1;
  const priceMin = options.priceMin === undefined ? 40 : options.priceMin;
  const priceMax = options.priceMax === undefined ? 80 : options.priceMax;
  return {
    id: options.id ?? `service-${counter}`,
    title: options.title ?? `Service ${counter}`,
    priceMin: priceMin === null ? null : decimal(priceMin),
    priceMax: priceMax === null ? null : decimal(priceMax),
    durationMin: options.durationMin === undefined ? 60 : options.durationMin,
  };
}

export function createCategory(slug: string): CategoryRow {
  return { slug, nameFr: slug, nameAr: slug, nameEn: slug, icon: 'build' };
}

export type CreateProviderOptions = Readonly<{
  id?: string;
  name?: string;
  /** The display name of the area ('Ben Arous' by default). */
  area?: string | null;
  /** The governorate code ('BEN_AROUS' by default). */
  governorate?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** The service area (R15): a circle or a polygon, as stored. None by default. */
  serviceArea?: unknown;
  /** Category slugs. */
  categories?: readonly string[];
  rating?: number;
  ratingCount?: number;
  status?: ProviderStatus;
  /** Without it the provider has one service, so it is listed. Pass [] for none. */
  services?: readonly ServiceRow[];
}>;

export function createProvider(options: CreateProviderOptions = {}): ProviderRow {
  counter += 1;
  const id = options.id ?? `provider-${counter}`;
  return {
    id,
    bio: null,
    area: options.area === undefined ? 'Ben Arous' : options.area,
    governorate: options.governorate === undefined ? 'BEN_AROUS' : options.governorate,
    latitude: options.lat ?? null,
    longitude: options.lng ?? null,
    serviceArea: options.serviceArea ?? null,
    ratingAvg: options.rating ?? 4,
    ratingCount: options.ratingCount ?? 3,
    user: { name: options.name ?? `Provider ${id}` },
    categories: (options.categories ?? ['plumbing']).map(createCategory),
    services: options.services ? [...options.services] : [createService()],
    status: options.status ?? 'APPROVED',
  };
}

type Range = { gte?: number; lte?: number };

// The keys of the search that this fake understands: status, services.some, categories.some.slug,
// governorate, area, the latitude / longitude range of the radius, `id: { in }` (the rows of one page)
// `OR` (the text search, or the box of the radius OR a service area), `AND` (a list of such
// conditions) and `serviceArea: { not: DbNull }` (the providers that have a service area, R15).
// A key it does not know makes the test fail, so a query that builds a filter nobody tested is noticed.
const KNOWN = [
  'status',
  'services',
  'categories',
  'governorate',
  'area',
  'latitude',
  'longitude',
  'id',
  'OR',
  'AND',
  'serviceArea',
  'ratingAvg',
];

// SQL LIKE '%text%' of the text search: the `\%` and `\_` of escapeLike are plain characters, and the
// collation of the columns ignores case (accents are not needed by these tests).
function contains(value: string | null, pattern: string): boolean {
  if (value === null) return false;
  return value.toLowerCase().includes(pattern.replace(/\\([\\%_])/g, '$1').toLowerCase());
}

type TextCondition = Record<string, unknown>;

// One branch of the text search of lib/search/query.ts (name, bio, a service title, a category name).
function matchesText(provider: ProviderRow, condition: TextCondition): boolean {
  const user = condition.user as { name: { contains: string } } | undefined;
  if (user) return contains(provider.user.name, user.name.contains);
  const bio = condition.bio as { contains: string } | undefined;
  if (bio) return contains(provider.bio, bio.contains);
  const services = condition.services as { some: { title: { contains: string } } } | undefined;
  if (services) {
    return provider.services.some((service) =>
      contains(service.title, services.some.title.contains),
    );
  }
  const categories = condition.categories as { some: { OR: TextCondition[] } } | undefined;
  if (categories) {
    return provider.categories.some((category) =>
      categories.some.OR.some((names) =>
        Object.entries(names).some(([key, value]) =>
          contains(
            (category as unknown as Record<string, string>)[key],
            (value as { contains: string }).contains,
          ),
        ),
      ),
    );
  }
  throw new Error(`the fake findMany does not know the text condition ${Object.keys(condition)}`);
}

// A branch of the text search (one key: user, bio, services.some.title or categories.some.OR), as
// opposed to a branch that is a filter of its own (the box of the radius, a service area).
function isTextCondition(condition: TextCondition): boolean {
  const keys = Object.keys(condition);
  if (keys.length !== 1) return false;
  const [key] = keys;
  const some = (condition[key] as { some?: Record<string, unknown> } | undefined)?.some;
  return (
    key === 'user' ||
    key === 'bio' ||
    (key === 'services' && some?.title !== undefined) ||
    (key === 'categories' && some?.OR !== undefined)
  );
}

function inRange(value: number | null, range: Range): boolean {
  if (value === null) return false;
  return (
    (range.gte === undefined || value >= range.gte) &&
    (range.lte === undefined || value <= range.lte)
  );
}

type PriceCondition = { lte?: number; lt?: number; not?: null };

// `services`: `some: {}` (at least one service, listed.ts), and the price filter of R26:
// `some: { priceMin: { lte } | { not: null } }` and `none: { priceMin: { lt } }`.
function matchesServices(provider: ProviderRow, condition: unknown): boolean {
  const { some, none } = condition as {
    some?: { priceMin?: PriceCondition };
    none?: { priceMin: PriceCondition };
  };
  const price = (service: ServiceRow) => service.priceMin?.toNumber() ?? null;
  const matches = (value: number | null, range: PriceCondition) => {
    if (value === null) return false;
    if (range.lte !== undefined && value > range.lte) return false;
    if (range.lt !== undefined && value >= range.lt) return false;
    return true;
  };
  if (none) return !provider.services.some((service) => matches(price(service), none.priceMin));
  if (some?.priceMin) {
    const range = some.priceMin;
    return provider.services.some((service) => matches(price(service), range));
  }
  if (some && Object.keys(some).length === 0) return provider.services.length > 0;
  throw new Error(`the fake findMany does not know: services ${JSON.stringify(condition)}`);
}

export function matchesWhere(provider: ProviderRow, where: Record<string, unknown>): boolean {
  const unknown = Object.keys(where).filter((key) => !KNOWN.includes(key));
  if (unknown.length > 0) throw new Error(`the fake findMany does not know: ${unknown.join(', ')}`);

  if (where.status !== undefined && provider.status !== where.status) return false;
  if (where.services !== undefined && !matchesServices(provider, where.services)) return false;
  if (where.ratingAvg !== undefined && !inRange(provider.ratingAvg, where.ratingAvg as Range)) {
    return false;
  }
  if (where.categories !== undefined) {
    const slug = (where.categories as { some: { slug: string } }).some.slug;
    if (!provider.categories.some((category) => category.slug === slug)) return false;
  }
  if (where.governorate !== undefined && provider.governorate !== where.governorate) return false;
  if (where.area !== undefined && provider.area !== where.area) return false;
  if (where.id !== undefined && !(where.id as { in: string[] }).in.includes(provider.id))
    return false;
  if (
    where.OR !== undefined &&
    !(where.OR as TextCondition[]).some((condition) =>
      isTextCondition(condition)
        ? matchesText(provider, condition)
        : matchesWhere(provider, condition),
    )
  ) {
    return false;
  }
  if (
    where.AND !== undefined &&
    !(where.AND as Record<string, unknown>[]).every((condition) =>
      matchesWhere(provider, condition),
    )
  ) {
    return false;
  }
  if (where.serviceArea !== undefined) {
    if ((where.serviceArea as { not?: unknown }).not !== Prisma.DbNull) {
      throw new Error(`the fake findMany does not know: serviceArea ${String(where.serviceArea)}`);
    }
    if (provider.serviceArea === null) return false;
  }
  if (where.latitude !== undefined && !inRange(provider.latitude, where.latitude as Range)) {
    return false;
  }
  if (where.longitude !== undefined && !inRange(provider.longitude, where.longitude as Range)) {
    return false;
  }
  return true;
}

type Select = { [key: string]: true | { select: Select } | undefined };
type OrderBy = Record<string, 'asc' | 'desc'>[];

// Only the fields that `select` asks for, like Prisma: code that reads a field it did not select
// gets `undefined` and the test notices it.
function pick(row: Record<string, unknown>, select: Select): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, wanted] of Object.entries(select)) {
    if (wanted === undefined) continue;
    const value = row[key];
    if (wanted === true) out[key] = value;
    else if (Array.isArray(value))
      out[key] = value.map((item: Record<string, unknown>) => pick(item, wanted.select));
    else if (value !== null && typeof value === 'object')
      out[key] = pick(value as Record<string, unknown>, wanted.select);
    else out[key] = value;
  }
  return out;
}

// Sorts like SQL ORDER BY on plain columns (numbers and the ids).
function compareBy(orderBy: OrderBy) {
  return (a: ProviderRow, b: ProviderRow): number => {
    for (const part of orderBy) {
      const [key, direction] = Object.entries(part)[0];
      const x = (a as unknown as Record<string, number | string>)[key];
      const y = (b as unknown as Record<string, number | string>)[key];
      if (x === y) continue;
      const order = x < y ? -1 : 1;
      return direction === 'asc' ? order : -order;
    }
    return 0;
  };
}

// A stand-in for `prisma.providerProfile.findMany` over `providers`: the `where`, then `orderBy`,
// `skip`, `take` and `select` when the query gives them.
export function fakeFindMany(providers: readonly ProviderRow[]) {
  return async ({
    where,
    select,
    orderBy,
    skip,
    take,
  }: {
    where: Record<string, unknown>;
    select?: Select;
    orderBy?: OrderBy;
    skip?: number;
    take?: number;
  }) => {
    let rows = providers.filter((provider) => matchesWhere(provider, where));
    if (orderBy) rows = [...rows].sort(compareBy(orderBy));
    rows = rows.slice(skip ?? 0, take === undefined ? undefined : (skip ?? 0) + take);
    return select ? rows.map((row) => pick(row, select)) : rows;
  };
}

// A stand-in for `prisma.providerProfile.count` over the same `providers`.
export function fakeCount(providers: readonly ProviderRow[]) {
  return async ({ where }: { where: Record<string, unknown> }) =>
    providers.filter((provider) => matchesWhere(provider, where)).length;
}
