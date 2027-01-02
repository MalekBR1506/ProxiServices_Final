import type { AdminActionType, Prisma, ProviderStatus } from '@/app/generated/prisma/client';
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
  delegation: true,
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
    delegation: row.delegation,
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
  | { kind: 'conflict'; status: ProviderStatus }
  // Approving a provider whose email is not verified (see changeProviderStatus).
  | { kind: 'email_not_verified' };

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
    // A provider can only be APPROVED once its email is verified (POST /api/auth/verify-email): the
    // condition is part of the same update, so it can not change between a check and the write.
    // Suspending does not need it.
    const { count } = await tx.providerProfile.updateMany({
      // A deleted account is never given back to the search (R17): approving it is a conflict. A
      // provider is approved only once the email is verified.
      where: {
        id,
        status: { in: [...from] },
        user: {
          deletedAt: null,
          ...(action === 'approve' ? { emailVerifiedAt: { not: null } } : {}),
        },
      },
      data: { status: to },
    });

    if (count === 0) {
      // Nothing was updated: either there is no such provider, or its status does not allow the action,
      // or (approve) the email is not verified.
      const current = await tx.providerProfile.findUnique({
        where: { id },
        select: { status: true, user: { select: { emailVerifiedAt: true } } },
      });
      if (!current) return { kind: 'not_found' };
      const statusAllows = (from as readonly ProviderStatus[]).includes(current.status);
      if (action === 'approve' && statusAllows && current.user.emailVerifiedAt === null) {
        return { kind: 'email_not_verified' };
      }
      return { kind: 'conflict', status: current.status };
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
