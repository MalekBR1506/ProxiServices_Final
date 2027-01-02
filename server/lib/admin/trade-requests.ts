import type { Prisma, TradeRequestStatus } from '@/app/generated/prisma/client';
import { logAdminAction } from '@/lib/admin/log';
import { prisma } from '@/lib/prisma';
import { coverNeeds } from '@/lib/unmet-needs/cover';
import {
  DEFAULT_LIMIT,
  type AdminTradeRequestsQuery,
  type TradeRequestDecision,
} from '@/lib/validation/admin';

// The trade requests, seen by an admin (docs/api-contract.md, "Admin trade requests"): the list, and the
// decision. The provider side (asking for a trade, reading the answer) is lib/providers/trade-request.ts.

// Never the email or the phone of the provider: the admin needs to know who asks, not how to reach them.
const requestSelect = {
  id: true,
  text: true,
  status: true,
  reason: true,
  createdAt: true,
  decidedAt: true,
  provider: {
    select: {
      id: true,
      delegation: true,
      user: { select: { name: true } },
      categories: { select: { slug: true, nameFr: true }, orderBy: { nameFr: 'asc' } },
    },
  },
} satisfies Prisma.TradeRequestSelect;

type Row = Prisma.TradeRequestGetPayload<{ select: typeof requestSelect }>;

export type AdminTradeRequest = {
  id: string;
  text: string;
  status: TradeRequestStatus;
  reason: string | null;
  createdAt: Date;
  decidedAt: Date | null;
  provider: {
    id: string;
    name: string;
    delegation: string;
    categories: { slug: string; nameFr: string }[];
  };
};

function toAdminTradeRequest(row: Row): AdminTradeRequest {
  return {
    id: row.id,
    text: row.text,
    status: row.status,
    reason: row.reason,
    createdAt: row.createdAt,
    decidedAt: row.decidedAt,
    provider: {
      id: row.provider.id,
      name: row.provider.user.name,
      delegation: row.provider.delegation,
      categories: row.provider.categories,
    },
  };
}

// One page, the PENDING requests first (the oldest first: the one that waits the longest is on top),
// then the ACCEPTED and the REFUSED ones. The order of `status` is the order of the values of the
// enum (PENDING, ACCEPTED, REFUSED), which the database sorts by. The id breaks ties, so a page never
// repeats or skips a request.
export async function listTradeRequests(query: AdminTradeRequestsQuery) {
  const page = query.page ?? 1;
  const limit = query.limit ?? DEFAULT_LIMIT;
  const where: Prisma.TradeRequestWhereInput = query.status ? { status: query.status } : {};

  const [total, rows] = await Promise.all([
    prisma.tradeRequest.count({ where }),
    prisma.tradeRequest.findMany({
      where,
      select: requestSelect,
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }, { id: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
  ]);

  return { items: rows.map(toAdminTradeRequest), page, limit, total };
}

export type DecideResult =
  | {
      kind: 'ok';
      tradeRequest: AdminTradeRequest;
      // The trade given to the provider; `created` is true when this decision made it.
      category: {
        id: string;
        slug: string;
        nameFr: string;
        nameAr: string;
        nameEn: string;
        icon: string;
      } | null;
      created: boolean;
    }
  | { kind: 'not_found' }
  | { kind: 'conflict'; status: TradeRequestStatus };

// Accepts or refuses a PENDING request for the admin `adminId`. Everything is ONE transaction:
//  - the status changes with ONE conditional update ("where the id matches and it is still PENDING"), so
//    two admins who click together can not both win: the second one gets a 409;
//  - ACCEPTED finds the category by its slug or creates it, then adds it to the provider (a provider who
//    already has it is left as it is);
//  - the row of the admin log is written with the same client.
// If any step throws, nothing is changed (the route answers 500). A 404 or a 409 writes no log row.
export async function decideTradeRequest(
  id: string,
  decision: TradeRequestDecision,
  adminId: string,
): Promise<DecideResult> {
  return prisma.$transaction(async (tx): Promise<DecideResult> => {
    const { count } = await tx.tradeRequest.updateMany({
      where: { id, status: 'PENDING' },
      data: {
        status: decision.status,
        reason: decision.status === 'REFUSED' ? decision.reason : null,
        decidedAt: new Date(),
      },
    });

    if (count === 0) {
      const current = await tx.tradeRequest.findUnique({ where: { id }, select: { status: true } });
      return current ? { kind: 'conflict', status: current.status } : { kind: 'not_found' };
    }

    let category: Extract<DecideResult, { kind: 'ok' }>['category'] = null;
    let created = false;

    if (decision.status === 'ACCEPTED') {
      const wanted = decision.category;
      const found = await tx.category.findUnique({ where: { slug: wanted.slug } });
      created = found === null;
      category = found ?? (await tx.category.create({ data: wanted }));
      // A trade that did not exist covers the needs that clients wrote for it (M31).
      if (created) await coverNeeds(tx, category);

      const request = await tx.tradeRequest.findUniqueOrThrow({
        where: { id },
        select: { providerId: true },
      });
      await tx.providerProfile.update({
        where: { id: request.providerId },
        data: { categories: { connect: { id: category.id } } },
        select: { id: true },
      });
    }

    await logAdminAction(tx, {
      adminId,
      action: decision.status === 'ACCEPTED' ? 'TRADE_REQUEST_ACCEPTED' : 'TRADE_REQUEST_REFUSED',
      targetType: 'TRADE_REQUEST',
      targetId: id,
      note: decision.status === 'ACCEPTED' ? decision.category.slug : decision.reason,
    });

    const row = await tx.tradeRequest.findUniqueOrThrow({ where: { id }, select: requestSelect });
    return {
      kind: 'ok',
      tradeRequest: toAdminTradeRequest(row),
      category,
      created,
    };
  });
}
