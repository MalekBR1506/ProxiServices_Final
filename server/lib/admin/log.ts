import type { AdminActionType, AdminTargetType, Prisma } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';
import { DEFAULT_LIMIT, type AdminLogQuery } from '@/lib/validation/admin';

// The log of what the admins do (model AdminAction, docs/api-contract.md, "Admin"). Every route that
// changes something as an admin calls this helper, so the log is written the same way everywhere:
// the provider routes (M15), the report routes (I18) and the chat flags (M20).

export type AdminActionInput = {
  adminId: string;
  action: AdminActionType;
  targetType: AdminTargetType;
  // The id of the provider profile, the report or the chat message the admin acted on.
  targetId: string;
  note?: string;
};

// Writes ONE row with the transaction client it receives, never with its own client: the caller opens a
// `prisma.$transaction`, changes what the admin asked for and calls this inside it, so the change and
// its log row succeed or fail together. If this throws, the caller's transaction is rolled back.
export async function logAdminAction(
  tx: Pick<Prisma.TransactionClient, 'adminAction'>,
  { adminId, action, targetType, targetId, note }: AdminActionInput,
) {
  return tx.adminAction.create({
    data: { adminId, action, targetType, targetId, note: note ?? null },
    select: { id: true },
  });
}

// The fields that are read. The admin is only { id, name }: the email, the phone and the password hash
// are not selected, so they can not leave by mistake.
const logSelect = {
  id: true,
  action: true,
  targetType: true,
  targetId: true,
  note: true,
  createdAt: true,
  admin: { select: { id: true, name: true } },
} satisfies Prisma.AdminActionSelect;

export type AdminLogItem = {
  id: string;
  action: AdminActionType;
  targetType: AdminTargetType;
  targetId: string;
  note: string | null;
  createdAt: Date;
  admin: { id: string; name: string };
  // The name of what the admin acted on when it is known: the name of the provider for a PROVIDER
  // target. null for the other targets, and for a provider that does not exist any more.
  targetName: string | null;
};

// One page of the log, newest first (the id breaks ties, so a page never repeats or skips a row), with
// the optional filters on the target. The page, the filter and the count are done by the database. The
// names of the providers come from ONE more query for the whole page, not one per row.
export async function listAdminLog(query: AdminLogQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where: Prisma.AdminActionWhereInput = {
    ...(query.targetType ? { targetType: query.targetType } : {}),
    ...(query.targetId ? { targetId: query.targetId } : {}),
  };

  const [total, rows] = await Promise.all([
    prisma.adminAction.count({ where }),
    prisma.adminAction.findMany({
      where,
      select: logSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  const providerIds = [
    ...new Set(rows.filter((row) => row.targetType === 'PROVIDER').map((row) => row.targetId)),
  ];
  const providers =
    providerIds.length === 0
      ? []
      : await prisma.providerProfile.findMany({
          where: { id: { in: providerIds } },
          select: { id: true, user: { select: { name: true } } },
        });
  const names = new Map(providers.map((provider) => [provider.id, provider.user.name]));

  const items: AdminLogItem[] = rows.map((row) => ({
    ...row,
    targetName: row.targetType === 'PROVIDER' ? (names.get(row.targetId) ?? null) : null,
  }));
  return { items, page, limit, total };
}
