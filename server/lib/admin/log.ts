import type { AdminActionType, AdminTargetType, Prisma } from '@/app/generated/prisma/client';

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
