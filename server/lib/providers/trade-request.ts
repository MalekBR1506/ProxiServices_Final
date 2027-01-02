import type { Prisma, TradeRequestStatus } from '@/app/generated/prisma/client';
import { prisma } from '@/lib/prisma';

// The trade requests of the logged-in provider (docs/api-contract.md, "Provider trade requests"): a
// provider asks for a trade that is not in the list of categories. The provider is always found from the
// user id of the token. Accepting or refusing a request is the admin side and is not here.

const tradeRequestSelect = {
  id: true,
  text: true,
  status: true,
  reason: true,
  createdAt: true,
  decidedAt: true,
} satisfies Prisma.TradeRequestSelect;

export type TradeRequestObject = {
  id: string;
  text: string;
  status: TradeRequestStatus;
  reason: string | null;
  createdAt: string;
  decidedAt: string | null;
};

type Row = Prisma.TradeRequestGetPayload<{ select: typeof tradeRequestSelect }>;

function toObject(row: Row): TradeRequestObject {
  return {
    id: row.id,
    text: row.text,
    status: row.status,
    reason: row.reason,
    createdAt: row.createdAt.toISOString(),
    decidedAt: row.decidedAt ? row.decidedAt.toISOString() : null,
  };
}

// Same text for the comparisons: no space around it, no difference of upper and lower case. The check
// is made here and not by the collation of the database, so it does not depend on it.
export function normalizeTradeText(value: string): string {
  return value.trim().toLocaleLowerCase();
}

async function profileIdOf(userId: string): Promise<string | null> {
  const profile = await prisma.providerProfile.findUnique({
    where: { userId },
    select: { id: true },
  });
  return profile?.id ?? null;
}

export type ListTradeRequestsResult =
  { kind: 'ok'; tradeRequests: TradeRequestObject[] } | { kind: 'not-found' };

// The requests of the provider, the newest first (the id keeps the order stable).
export async function listTradeRequests(userId: string): Promise<ListTradeRequestsResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const rows = await prisma.tradeRequest.findMany({
    where: { providerId },
    select: tradeRequestSelect,
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return { kind: 'ok', tradeRequests: rows.map(toObject) };
}

// The most PENDING requests one provider can have at the same time, so one provider cannot flood the
// admin list. A request that was accepted or refused does not count.
export const MAX_PENDING_TRADE_REQUESTS = 5;

export type CreateTradeRequestResult =
  | { kind: 'created'; tradeRequest: TradeRequestObject }
  | { kind: 'not-found' }
  // The text is already the name (French, Arabic or English) of a trade of the list.
  | { kind: 'existing-trade' }
  // The provider already has a PENDING request with this text.
  | { kind: 'duplicate' }
  // The provider already has MAX_PENDING_TRADE_REQUESTS PENDING requests.
  | { kind: 'too-many' };

// The check of the pending requests and the creation happen in ONE transaction, and the first thing it
// does is to lock the row of the provider (SELECT ... FOR UPDATE), like lib/booking/create.ts. Two taps
// that arrive at the same moment are therefore handled one after the other: the second one waits, then
// sees the request of the first and gets the 409. The lock is taken first on purpose: the first plain
// read of a transaction fixes what it can see (MariaDB, REPEATABLE READ), so it must come after the wait.
export async function createTradeRequest(
  userId: string,
  input: { text: string },
): Promise<CreateTradeRequestResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const wanted = normalizeTradeText(input.text);

  const categories = await prisma.category.findMany({
    select: { nameFr: true, nameAr: true, nameEn: true },
  });
  const isExisting = categories.some((category) =>
    [category.nameFr, category.nameAr, category.nameEn].some(
      (name) => normalizeTradeText(name) === wanted,
    ),
  );
  if (isExisting) return { kind: 'existing-trade' };

  return prisma.$transaction(async (tx): Promise<CreateTradeRequestResult> => {
    await tx.$queryRaw`SELECT id FROM provider_profiles WHERE id = ${providerId} FOR UPDATE`;

    const pending = await tx.tradeRequest.findMany({
      where: { providerId, status: 'PENDING' },
      select: { text: true },
    });
    if (pending.some((request) => normalizeTradeText(request.text) === wanted)) {
      return { kind: 'duplicate' };
    }
    if (pending.length >= MAX_PENDING_TRADE_REQUESTS) return { kind: 'too-many' };

    const row = await tx.tradeRequest.create({
      data: { providerId, text: input.text },
      select: tradeRequestSelect,
    });
    return { kind: 'created', tradeRequest: toObject(row) };
  });
}
