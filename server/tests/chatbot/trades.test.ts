import { beforeEach, describe, expect, it, vi } from 'vitest';

const prismaMock = vi.hoisted(() => ({ category: { findMany: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

import {
  TRADES_TTL_MS,
  clearTradesCache,
  getChatReplySchema,
  getTradeSlugs,
  getTrades,
  tradeListForPrompt,
} from '../../lib/chatbot/trades';
import { CATEGORY_SLUGS } from '../../lib/chatbot/types';

const row = (slug: string) => ({ slug, nameFr: slug, nameAr: slug, nameEn: slug });
const ANSWER = {
  reply: 'Je vous montre les fontainiers.',
  safety: 'ok',
  category: 'well-drilling',
  urgency: 'normal',
  action: 'suggest_providers',
  language: 'fr',
};

beforeEach(() => {
  clearTradesCache();
  prismaMock.category.findMany
    .mockReset()
    .mockResolvedValue([row('plumbing'), row('well-drilling')]);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('getTrades', () => {
  it('reads the trades of the database, and keeps them for the delay', async () => {
    const first = await getTrades(1_000);
    const second = await getTrades(1_000 + TRADES_TTL_MS - 1);

    expect(first.map(({ slug }) => slug)).toEqual(['plumbing', 'well-drilling']);
    expect(second).toBe(first);
    expect(prismaMock.category.findMany).toHaveBeenCalledTimes(1);
  });

  it('reads them again when the delay is over', async () => {
    await getTrades(1_000);
    prismaMock.category.findMany.mockResolvedValue([row('plumbing')]);

    const later = await getTrades(1_000 + TRADES_TTL_MS);

    expect(later.map(({ slug }) => slug)).toEqual(['plumbing']);
    expect(prismaMock.category.findMany).toHaveBeenCalledTimes(2);
  });

  it('reads them again after clearTradesCache (a trade was accepted)', async () => {
    await getTrades(1_000);
    clearTradesCache();
    await getTrades(1_001);

    expect(prismaMock.category.findMany).toHaveBeenCalledTimes(2);
  });

  it('keeps the last list when the database fails, without logging the error', async () => {
    await getTrades(1_000);
    prismaMock.category.findMany.mockRejectedValue(new Error('secret query text'));

    const later = await getTrades(1_000 + TRADES_TTL_MS);

    expect(later.map(({ slug }) => slug)).toEqual(['plumbing', 'well-drilling']);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret');
  });

  it('falls back to the slugs of the seed when there is no list at all', async () => {
    prismaMock.category.findMany.mockRejectedValue(new Error('down'));
    expect((await getTradeSlugs()).sort()).toEqual([...CATEGORY_SLUGS].sort());

    clearTradesCache();
    prismaMock.category.findMany.mockResolvedValue([]);
    expect((await getTradeSlugs()).sort()).toEqual([...CATEGORY_SLUGS].sort());
  });
});

describe('the trades in the prompt and in the schema', () => {
  it('lists the slugs of the database for the prompt', async () => {
    expect(await tradeListForPrompt()).toBe('plumbing, well-drilling');
  });

  it('accepts a trade created by an admin and refuses one that does not exist', async () => {
    const schema = await getChatReplySchema();

    expect(schema.safeParse(ANSWER).success).toBe(true);
    expect(schema.safeParse({ ...ANSWER, category: 'astronomy' }).success).toBe(false);
  });
});
