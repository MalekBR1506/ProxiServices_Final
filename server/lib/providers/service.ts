import { Prisma, type Governorate, type ProviderStatus } from '@/app/generated/prisma/client';
import { placeOf, type Point } from '@/lib/geo';
import { prisma } from '@/lib/prisma';
import type { ProfileUpdateInput, ServiceInput } from '@/lib/validation/provider';
import { parseServiceArea, type ServiceArea } from '@/lib/validation/service-area';

import { findDelegation, GOVERNORATE_CODES } from '../../prisma/data/delegations';

// The provider service layer: everything the provider routes do with the database. The route files
// (app/api/provider/...) only parse the request, call one of these functions and shape the answer.
// See docs/api-contract.md, "Provider profile" and "Provider services".
//
// Everything here works on the logged-in provider: the profile is always found from the user id
// (`userId`) that comes from the token, never from an id sent by the client, so a provider can only
// ever read and change their own profile and services.

// The governorate and the area of the profile are never sent by the app: they are derived.
//  - From the position (latitude + longitude) when one is sent: the nearest reference point of
//    lib/geo (approximate near a border). The route already refused a position outside Tunisia.
//  - Otherwise from the old `delegation` field (one of the 27 delegations of Greater Tunis), still
//    accepted until the apps send a position. The validation already checked the name. The pin
//    moves to the centre of the delegation too (like the all_tunisia_positions migration), so the
//    position never points to another place than the area.
function placeFields(input: ProfileUpdateInput) {
  if (input.latitude !== undefined && input.longitude !== undefined) {
    const point: Point = { latitude: input.latitude, longitude: input.longitude };
    const place = placeOf(point);
    return place === null ? {} : { area: place.area, governorate: place.governorate };
  }
  if (input.delegation !== undefined) {
    const delegation = findDelegation(input.delegation);
    return delegation === undefined
      ? {}
      : {
          area: delegation.name,
          governorate: GOVERNORATE_CODES[delegation.governorate],
          latitude: delegation.latitude,
          longitude: delegation.longitude,
        };
  }
  return {};
}

// ---- Profile -------------------------------------------------------------------------------------

// The only fields that are read. The password hash is not in the list, so it can not leave by mistake.
const profileSelect = {
  id: true,
  bio: true,
  phone: true,
  area: true,
  governorate: true,
  latitude: true,
  longitude: true,
  serviceArea: true,
  ratingAvg: true,
  ratingCount: true,
  status: true,
  user: { select: { name: true, email: true } },
  categories: {
    select: { id: true, slug: true, nameFr: true, nameAr: true, nameEn: true, icon: true },
    orderBy: { nameFr: 'asc' },
  },
} satisfies Prisma.ProviderProfileSelect;

type ProfileRow = Prisma.ProviderProfileGetPayload<{ select: typeof profileSelect }>;

export type ProviderProfileObject = {
  id: string;
  name: string;
  email: string;
  phone: string;
  // Derived from the position (lib/geo, approximate near a border); null before a position is set.
  governorate: Governorate | null;
  area: string | null;
  // The old field: the same value as `area`, '' when unknown. Kept until the apps read `area`.
  delegation: string;
  bio: string;
  latitude: number | null;
  longitude: number | null;
  // The zone the provider works in (R15), or null: the search then uses the radius.
  serviceArea: ServiceArea | null;
  ratingAvg: number;
  ratingCount: number;
  status: ProviderStatus;
  categories: {
    id: string;
    slug: string;
    nameFr: string;
    nameAr: string;
    nameEn: string;
    icon: string;
  }[];
};

function toProfile(row: ProfileRow): ProviderProfileObject {
  return {
    id: row.id,
    name: row.user.name,
    email: row.user.email,
    phone: row.phone,
    governorate: row.governorate,
    area: row.area,
    delegation: row.area ?? '',
    bio: row.bio,
    latitude: row.latitude,
    longitude: row.longitude,
    serviceArea: parseServiceArea(row.serviceArea),
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    status: row.status,
    categories: row.categories,
  };
}

// The profile of the provider whose user id is `userId`, or null when there is none.
export async function getMyProfile(userId: string): Promise<ProviderProfileObject | null> {
  const row = await prisma.providerProfile.findUnique({
    where: { userId },
    select: profileSelect,
  });
  return row ? toProfile(row) : null;
}

export type UpdateResult =
  | { kind: 'updated'; profile: ProviderProfileObject }
  | { kind: 'not-found' }
  | { kind: 'unknown-categories'; ids: string[] };

// A partial update: only the fields that were sent change. `status`, `ratingAvg`, `ratingCount` and
// `userId` are not in ProfileUpdateInput, so they can never be written from here.
//
// The phone is written in both places that hold it (User.phone and ProviderProfile.phone), in the
// same nested write, which Prisma runs as one transaction: the account and the profile never disagree.
// `categoryIds` replaces the whole list of categories of the provider.
export async function updateProfile(
  userId: string,
  input: ProfileUpdateInput,
): Promise<UpdateResult> {
  const current = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (current === null) return { kind: 'not-found' };

  // A category that does not exist is a 400 for the client, not a 500 from the database.
  if (input.categoryIds !== undefined) {
    const found = await prisma.category.findMany({
      where: { id: { in: input.categoryIds } },
      select: { id: true },
    });
    const known = new Set(found.map((category) => category.id));
    const unknown = input.categoryIds.filter((id) => !known.has(id));
    if (unknown.length > 0) return { kind: 'unknown-categories', ids: unknown };
  }

  const row = await prisma.providerProfile.update({
    where: { id: current.id },
    data: {
      ...(input.bio !== undefined && { bio: input.bio }),
      ...placeFields(input),
      ...(input.latitude !== undefined && { latitude: input.latitude }),
      ...(input.longitude !== undefined && { longitude: input.longitude }),
      // null removes the area (Prisma writes SQL NULL with DbNull, not the JSON value null).
      ...(input.serviceArea !== undefined && {
        serviceArea:
          input.serviceArea === null ? Prisma.DbNull : (input.serviceArea as Prisma.InputJsonValue),
      }),
      ...(input.phone !== undefined && {
        phone: input.phone,
        user: { update: { phone: input.phone } },
      }),
      ...(input.categoryIds !== undefined && {
        categories: { set: input.categoryIds.map((id) => ({ id })) },
      }),
    },
    select: profileSelect,
  });
  return { kind: 'updated', profile: toProfile(row) };
}

// ---- Services ------------------------------------------------------------------------------------

// The owner of a service is always found from the logged-in user: the provider id is never taken
// from the client.

const serviceSelect = {
  id: true,
  categoryId: true,
  title: true,
  description: true,
  priceMin: true,
  priceMax: true,
  durationMin: true,
} satisfies Prisma.ServiceSelect;

type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>;

export type ServiceObject = {
  id: string;
  categoryId: string;
  title: string;
  description: string;
  priceMin: number | null;
  priceMax: number | null;
  durationMin: number | null;
};

// Prices are numbers in DT (like the public search), `null` when the provider gave none.
function toService(row: ServiceRow): ServiceObject {
  return {
    id: row.id,
    categoryId: row.categoryId,
    title: row.title,
    description: row.description,
    priceMin: row.priceMin?.toNumber() ?? null,
    priceMax: row.priceMax?.toNumber() ?? null,
    durationMin: row.durationMin,
  };
}

export type ListResult = { kind: 'listed'; services: ServiceObject[] } | { kind: 'not-found' };

// Every service of the provider whose user id is `userId`, sorted by title.
export async function listServices(userId: string): Promise<ListResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (profile === null) return { kind: 'not-found' };

  const rows = await prisma.service.findMany({
    where: { providerId: profile.id },
    select: serviceSelect,
    orderBy: [{ title: 'asc' }, { id: 'asc' }],
  });
  return { kind: 'listed', services: rows.map(toService) };
}

export type CreateResult =
  | { kind: 'created'; service: ServiceObject }
  | { kind: 'not-found' }
  | { kind: 'unknown-category'; id: string };

export async function createService(userId: string, input: ServiceInput): Promise<CreateResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (profile === null) return { kind: 'not-found' };

  // A category that does not exist is a 400 for the client, not a 500 from the foreign key.
  const category = await prisma.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true },
  });
  if (category === null) return { kind: 'unknown-category', id: input.categoryId };

  const row = await prisma.service.create({
    data: {
      providerId: profile.id,
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      priceMin: input.priceMin ?? null,
      priceMax: input.priceMax ?? null,
      durationMin: input.durationMin ?? null,
    },
    select: serviceSelect,
  });
  return { kind: 'created', service: toService(row) };
}

export type UpdateServiceResult =
  | { kind: 'updated'; service: ServiceObject }
  | { kind: 'not-found' }
  | { kind: 'unknown-category'; id: string };

// A full update of one service (same fields as the creation). The service is looked up with BOTH its
// id and the id of the caller's profile: the service of another provider is "not found", like one that
// does not exist, so nothing is revealed about it.
export async function updateService(
  userId: string,
  serviceId: string,
  input: ServiceInput,
): Promise<UpdateServiceResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (profile === null) return { kind: 'not-found' };

  const own = await prisma.service.findFirst({
    where: { id: serviceId, providerId: profile.id },
    select: { id: true },
  });
  if (own === null) return { kind: 'not-found' };

  const category = await prisma.category.findUnique({
    where: { id: input.categoryId },
    select: { id: true },
  });
  if (category === null) return { kind: 'unknown-category', id: input.categoryId };

  // `providerId` is not in `data`: a service never changes owner.
  const row = await prisma.service.update({
    where: { id: own.id },
    data: {
      categoryId: input.categoryId,
      title: input.title,
      description: input.description,
      priceMin: input.priceMin ?? null,
      priceMax: input.priceMax ?? null,
      durationMin: input.durationMin ?? null,
    },
    select: serviceSelect,
  });
  return { kind: 'updated', service: toService(row) };
}

export type DeleteServiceResult =
  { kind: 'deleted'; service: ServiceObject } | { kind: 'not-found' };

// Deletes one service of the caller. A booking that points to the service is NOT blocked and NOT
// deleted: `Booking.serviceId` is optional with `onDelete: SetNull`, so the booking stays and loses
// only the link to the service (the booking answers already handle `service: null`).
export async function deleteService(
  userId: string,
  serviceId: string,
): Promise<DeleteServiceResult> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (profile === null) return { kind: 'not-found' };

  const own = await prisma.service.findFirst({
    where: { id: serviceId, providerId: profile.id },
    select: serviceSelect,
  });
  if (own === null) return { kind: 'not-found' };

  // The owner is in the `where` again, so the delete can never touch another provider's service.
  const { count } = await prisma.service.deleteMany({
    where: { id: own.id, providerId: profile.id },
  });
  if (count === 0) return { kind: 'not-found' };
  return { kind: 'deleted', service: toService(own) };
}
