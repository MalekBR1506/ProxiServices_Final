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

export type CreateTradeRequestResult =
  | { kind: 'created'; tradeRequest: TradeRequestObject }
  | { kind: 'not-found' }
  // The text is already the name (French, Arabic or English) of a trade of the list.
  | { kind: 'existing-trade' }
  // The provider already has a PENDING request with this text.
  | { kind: 'duplicate' };

export async function createTradeRequest(
  userId: string,
  input: { text: string },
): Promise<CreateTradeRequestResult> {
  const providerId = await profileIdOf(userId);
  if (providerId === null) return { kind: 'not-found' };

  const wanted = normalizeTradeText(input.text);

  const [categories, pending] = await Promise.all([
    prisma.category.findMany({ select: { nameFr: true, nameAr: true, nameEn: true } }),
    prisma.tradeRequest.findMany({
      where: { providerId, status: 'PENDING' },
      select: { text: true },
    }),
  ]);

  const isExisting = categories.some((category) =>
    [category.nameFr, category.nameAr, category.nameEn].some(
      (name) => normalizeTradeText(name) === wanted,
    ),
  );
  if (isExisting) return { kind: 'existing-trade' };
  if (pending.some((request) => normalizeTradeText(request.text) === wanted)) {
    return { kind: 'duplicate' };
  }

  const row = await prisma.tradeRequest.create({
    data: { providerId, text: input.text },
    select: tradeRequestSelect,
  });
  return { kind: 'created', tradeRequest: toObject(row) };
}
