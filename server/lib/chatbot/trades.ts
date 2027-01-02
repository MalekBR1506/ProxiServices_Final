import { prisma } from '@/lib/prisma';

import { CATEGORY_SLUGS, makeChatReplySchema } from './types';

// The trades that the chatbot knows, read from the table categories (the seed and the trades that an
// admin created after accepting a trade request, M25), not from a list written in the code. The list is
// kept in memory for TRADES_TTL_MS: the chatbot answers many messages and the trades change rarely. When
// an admin accepts a trade request the route calls clearTradesCache(), so the new trade is known at once
// on this server (other instances learn it at the end of the delay).
//
// If the database can not be read, the last list is used, and without any list the static slugs of the
// seed (CATEGORY_SLUGS): the chatbot never stops because of the trades.

export const TRADES_TTL_MS = 5 * 60 * 1000;

export type Trade = { slug: string; nameFr: string; nameAr: string; nameEn: string };

type Cache = { trades: Trade[]; expiresAt: number };
let cache: Cache | null = null;

export function clearTradesCache(): void {
  cache = null;
}

const SEED_TRADES: Trade[] = CATEGORY_SLUGS.map((slug) => ({
  slug,
  nameFr: slug,
  nameAr: slug,
  nameEn: slug,
}));

export async function getTrades(now: number = Date.now()): Promise<Trade[]> {
  if (cache && cache.expiresAt > now) return cache.trades;
  try {
    const rows = await prisma.category.findMany({
      select: { slug: true, nameFr: true, nameAr: true, nameEn: true },
      orderBy: { id: 'asc' },
    });
    if (rows.length === 0) return cache?.trades ?? SEED_TRADES;
    cache = { trades: rows, expiresAt: now + TRADES_TTL_MS };
    return rows;
  } catch (error) {
    // Only the kind of failure: a database error can carry the query.
    console.error('chat: the trades could not be read', {
      kind: error instanceof Error ? error.name : 'unknown',
    });
    return cache?.trades ?? SEED_TRADES;
  }
}

export async function getTradeSlugs(now?: number): Promise<[string, ...string[]]> {
  const [first, ...rest] = (await getTrades(now)).map(({ slug }) => slug);
  return first === undefined ? [...CATEGORY_SLUGS] : [first, ...rest];
}

// The line of the system prompt that lists the trades.
export async function tradeListForPrompt(now?: number): Promise<string> {
  return (await getTradeSlugs(now)).join(', ');
}

// The schema that checks an answer of the model against the trades of the database.
export async function getChatReplySchema(now?: number) {
  return makeChatReplySchema(await getTradeSlugs(now));
}
