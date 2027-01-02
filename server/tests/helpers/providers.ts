// Fixtures of the provider and search tests (no database). They build the rows that
// `prisma.providerProfile.findMany` returns for `providerSelect` (lib/search/query.ts), with the
// prices as Prisma returns them (an object with `toNumber`), and a small fake of `findMany` that
// applies the `where` of the search to a list of rows.
//
//   vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany: vi.fn() } } }));
//   findMany.mockImplementation(fakeFindMany([createProvider({ delegation: 'La Marsa' })]));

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
  delegation: string;
  latitude: number | null;
  longitude: number | null;
  ratingAvg: number;
  ratingCount: number;
  user: { name: string; avatarUrl: string | null };
  categories: CategoryRow[];
  services: ServiceRow[];
  status: ProviderStatus;
  // "En pause" until this date (lib/providers/pause.ts). null = available.
  pausedUntil: Date | null;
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
  /** The profile photo of the account. Without it: null (no photo). */
  avatarUrl?: string | null;
  delegation?: string;
  lat?: number | null;
  lng?: number | null;
  /** Category slugs. */
  categories?: readonly string[];
  rating?: number;
  ratingCount?: number;
  status?: ProviderStatus;
  /** Without it the provider has one service, so it is listed. Pass [] for none. */
  services?: readonly ServiceRow[];
  /** "En pause" until this date. Without it the provider is available. */
  pausedUntil?: Date | null;
}>;

export function createProvider(options: CreateProviderOptions = {}): ProviderRow {
  counter += 1;
  const id = options.id ?? `provider-${counter}`;
  return {
    id,
    bio: null,
    delegation: options.delegation ?? 'Ben Arous',
    latitude: options.lat ?? null,
    longitude: options.lng ?? null,
    ratingAvg: options.rating ?? 4,
    ratingCount: options.ratingCount ?? 3,
    user: { name: options.name ?? `Provider ${id}`, avatarUrl: options.avatarUrl ?? null },
    categories: (options.categories ?? ['plumbing']).map(createCategory),
    services: options.services ? [...options.services] : [createService()],
    status: options.status ?? 'APPROVED',
    pausedUntil: options.pausedUntil ?? null,
  };
}

type Range = { gte?: number; lte?: number };

// The keys of the search that this fake understands: status, services.some, categories.some.slug,
// delegation, the latitude / longitude range of the radius, and the pause (`AND` / `OR` lists and
// `pausedUntil`: null or { lte: date }). A key it does not know makes the test fail, so a query that
// builds a filter nobody tested is noticed.
const KNOWN = [
  'status',
  'services',
  'categories',
  'delegation',
  'latitude',
  'longitude',
  'AND',
  'OR',
  'pausedUntil',
];

function matchesPausedUntil(value: Date | null, condition: unknown): boolean {
  if (condition === null) return value === null;
  const { lte, ...rest } = condition as { lte?: Date };
  if (Object.keys(rest).length > 0 || lte === undefined) {
    throw new Error(`the fake findMany does not know: pausedUntil ${JSON.stringify(condition)}`);
  }
  return value !== null && value.getTime() <= lte.getTime();
}

function inRange(value: number | null, range: Range): boolean {
  if (value === null) return false;
  return (
    (range.gte === undefined || value >= range.gte) &&
    (range.lte === undefined || value <= range.lte)
  );
}

export function matchesWhere(provider: ProviderRow, where: Record<string, unknown>): boolean {
  const unknown = Object.keys(where).filter((key) => !KNOWN.includes(key));
  if (unknown.length > 0) throw new Error(`the fake findMany does not know: ${unknown.join(', ')}`);

  if (where.status !== undefined && provider.status !== where.status) return false;
  if (where.services !== undefined && provider.services.length === 0) return false;
  if (where.categories !== undefined) {
    const slug = (where.categories as { some: { slug: string } }).some.slug;
    if (!provider.categories.some((category) => category.slug === slug)) return false;
  }
  if (where.delegation !== undefined && provider.delegation !== where.delegation) return false;
  if (where.latitude !== undefined && !inRange(provider.latitude, where.latitude as Range)) {
    return false;
  }
  if (where.longitude !== undefined && !inRange(provider.longitude, where.longitude as Range)) {
    return false;
  }
  if (
    where.pausedUntil !== undefined &&
    !matchesPausedUntil(provider.pausedUntil, where.pausedUntil)
  ) {
    return false;
  }
  const all = (where.AND ?? []) as Record<string, unknown>[];
  if (!all.every((part) => matchesWhere(provider, part))) return false;
  const any = where.OR as Record<string, unknown>[] | undefined;
  if (any !== undefined && !any.some((part) => matchesWhere(provider, part))) return false;
  return true;
}

// A stand-in for `prisma.providerProfile.findMany` over `providers`.
export function fakeFindMany(providers: readonly ProviderRow[]) {
  return async ({ where }: { where: Record<string, unknown> }) =>
    providers.filter((provider) => matchesWhere(provider, where));
}
