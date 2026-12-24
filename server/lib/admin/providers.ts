import type {
  AdminActionType,
  Governorate,
  Prisma,
  ProviderStatus,
} from '@/app/generated/prisma/client';
import { logAdminAction } from '@/lib/admin/log';
import { prisma } from '@/lib/prisma';
import {
  DEFAULT_LIMIT,
  type AdminProvidersQuery,
  type ProviderAction,
} from '@/lib/validation/admin';

// The validation of the providers by an admin (docs/api-contract.md, "Admin"): the list and the
// change of status. Everything is counted and filtered by the database.

// What an admin may do, and from which statuses. Approving a SUSPENDED provider reinstates it,
// suspending a PENDING one rejects it. Anything else (approving an APPROVED provider...) is a 409.
export const TRANSITIONS = {
  approve: { to: 'APPROVED', from: ['PENDING', 'SUSPENDED'] },
  suspend: { to: 'SUSPENDED', from: ['PENDING', 'APPROVED'] },
} as const satisfies Record<
  ProviderAction,
  { to: ProviderStatus; from: readonly ProviderStatus[] }
>;

// What is written in the admin log for each action.
const LOG_ACTIONS = {
  approve: 'PROVIDER_APPROVED',
  suspend: 'PROVIDER_SUSPENDED',
} as const satisfies Record<ProviderAction, AdminActionType>;

// The only fields that are read. The password hash is not in the list, so it can not leave by mistake.
const providerSelect = {
  id: true,
  bio: true,
  area: true,
  governorate: true,
  ratingAvg: true,
  ratingCount: true,
  status: true,
  user: { select: { name: true, email: true, phone: true, createdAt: true } },
  categories: {
    select: { slug: true, nameFr: true, nameAr: true, nameEn: true },
    orderBy: { nameFr: 'asc' },
  },
  _count: { select: { services: true } },
} satisfies Prisma.ProviderProfileSelect;

type ProviderRow = Prisma.ProviderProfileGetPayload<{ select: typeof providerSelect }>;

export type AdminProvider = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  // Derived from the position (lib/geo, approximate near a border); null before a position is set.
  governorate: Governorate | null;
  area: string | null;
  // The old field: the same value as `area`, '' when unknown. Kept until the apps read `area`.
  delegation: string;
  bio: string;
  categories: { slug: string; nameFr: string; nameAr: string; nameEn: string }[];
  servicesCount: number;
  ratingAvg: number;
  ratingCount: number;
  status: ProviderStatus;
  // When the account was created: a provider profile has no date of its own.
  registeredAt: Date;
};

function toAdminProvider(row: ProviderRow): AdminProvider {
  return {
    id: row.id,
    name: row.user.name,
    email: row.user.email,
    phone: row.user.phone,
    governorate: row.governorate,
    area: row.area,
    delegation: row.area ?? '',
    bio: row.bio,
    categories: row.categories,
    servicesCount: row._count.services,
    ratingAvg: row.ratingAvg,
    ratingCount: row.ratingCount,
    status: row.status,
    registeredAt: row.user.createdAt,
  };
}

// One page of providers, newest account first (the id breaks ties, so a page never repeats or skips a
// provider). Without a status, every provider is listed.
export async function listProviders(query: AdminProvidersQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where: Prisma.ProviderProfileWhereInput = query.status ? { status: query.status } : {};

  const [total, rows] = await Promise.all([
    prisma.providerProfile.count({ where }),
    prisma.providerProfile.findMany({
      where,
      select: providerSelect,
      orderBy: [{ user: { createdAt: 'desc' } }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: rows.map(toAdminProvider), page, limit, total };
}

export type ChangeResult =
  | { kind: 'ok'; provider: AdminProvider }
  | { kind: 'not_found' }
  | { kind: 'conflict'; status: ProviderStatus };

// Applies approve or suspend for the admin `adminId`. The change is ONE conditional update ("set the
// status where the id matches and the current status allows it"), so two admins who click at the same
// moment can not both win: the second one finds nothing to update and gets a 409.
//
// The update and the row of the admin log are in ONE transaction: if the log can not be written, the
// status is not changed either (the error goes up and the route answers 500). A 404 or a 409 changes
// nothing, so it writes no log row.
export async function changeProviderStatus(
  id: string,
  action: ProviderAction,
  adminId: string,
): Promise<ChangeResult> {
  const { to, from } = TRANSITIONS[action];

  return prisma.$transaction(async (tx): Promise<ChangeResult> => {
    const { count } = await tx.providerProfile.updateMany({
      // A deleted account is never given back to the search (R17): approving it is a conflict.
      where: { id, status: { in: [...from] }, user: { deletedAt: null } },
      data: { status: to },
    });

    if (count === 0) {
      // Nothing was updated: either there is no such provider, or its status does not allow the action.
      const current = await tx.providerProfile.findUnique({
        where: { id },
        select: { status: true },
      });
      return current ? { kind: 'conflict', status: current.status } : { kind: 'not_found' };
    }

    await logAdminAction(tx, {
      adminId,
      action: LOG_ACTIONS[action],
      targetType: 'PROVIDER',
      targetId: id,
    });

    const row = await tx.providerProfile.findUnique({ where: { id }, select: providerSelect });
    return row ? { kind: 'ok', provider: toAdminProvider(row) } : { kind: 'not_found' };
  });
}
