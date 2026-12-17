import type { Prisma, ProviderStatus } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import type { ProfileUpdateInput } from '@/lib/validation/provider';

// The profile of the logged-in provider (docs/api-contract.md, "Provider profile"): read it and
// change it. The profile is always found from the logged-in user (`userId`), never from an id sent by
// the client, so a provider can only ever read and change their own.

// The only fields that are read. The password hash is not in the list, so it can not leave by mistake.
const profileSelect = {
  id: true,
  bio: true,
  phone: true,
  delegation: true,
  latitude: true,
  longitude: true,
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
  delegation: string;
  bio: string;
  latitude: number | null;
  longitude: number | null;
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
    delegation: row.delegation,
    bio: row.bio,
    latitude: row.latitude,
    longitude: row.longitude,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    status: row.status,
    categories: row.categories,
  };
}

// The profile of the provider whose user id is `userId`, or null when there is none.
export async function getProfile(userId: string): Promise<ProviderProfileObject | null> {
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
      ...(input.delegation !== undefined && { delegation: input.delegation }),
      ...(input.latitude !== undefined && { latitude: input.latitude }),
      ...(input.longitude !== undefined && { longitude: input.longitude }),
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
