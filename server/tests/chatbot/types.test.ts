import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  ACTIONS,
  CATEGORY_SLUGS,
  chatReplyJsonSchema,
  chatReplySchema,
  LANGUAGES,
  MAX_REPLY_LENGTH,
  URGENCIES,
} from '../../lib/chatbot/types';

const valid = {
  reply: 'Je vous propose des plombiers près de chez vous.',
  category: 'plumbing',
  urgency: 'urgent',
  action: 'suggest_providers',
  language: 'fr',
};

describe('category slugs', () => {
  it('are exactly the categories of the seed, prisma/data/categories.ts (no category invented, none forgotten)', () => {
    // The base trades, then the ones added with the trade requests (newCategories): the bot has keywords
    // for all of them (lib/chatbot/categories.ts).
    const seed = readFileSync(new URL('../../prisma/data/categories.ts', import.meta.url), 'utf8');
    const start = seed.indexOf('baseCategories = [');
    const block = seed.slice(start, seed.indexOf('export const categories ='));
    const seeded = [...block.matchAll(/slug: '([a-z-]+)'/g)].map((match) => match[1]);

    expect(seeded.length).toBeGreaterThan(0);
    expect([...CATEGORY_SLUGS]).toEqual(seeded);
  });
});

describe('chatReplySchema: accepted answers', () => {
  it('accepts a complete answer', () => {
    expect(chatReplySchema.parse(valid)).toEqual(valid);
  });

  it('accepts every value of urgency, action and language that the doc lists', () => {
    expect([...URGENCIES]).toEqual(['low', 'normal', 'urgent']);
    expect([...ACTIONS]).toEqual(['ask_more', 'suggest_providers', 'open_booking', 'answer']);
    expect([...LANGUAGES]).toEqual(['fr', 'ar', 'derja', 'en']);

    for (const urgency of URGENCIES) {
      expect(chatReplySchema.safeParse({ ...valid, urgency }).success).toBe(true);
    }
    for (const language of LANGUAGES) {
      expect(chatReplySchema.safeParse({ ...valid, language }).success).toBe(true);
    }
  });

  it('accepts a null category for an answer (emergency, question, off-topic)', () => {
    const result = chatReplySchema.safeParse({ ...valid, category: null, action: 'answer' });

    expect(result.success).toBe(true);
  });

  it('accepts Arabic text and trims the reply', () => {
    const result = chatReplySchema.parse({
      ...valid,
      reply: '  مرحبا، شنوة المشكل؟  ',
      language: 'ar',
    });

    expect(result.reply).toBe('مرحبا، شنوة المشكل؟');
  });

  it('ignores a field the model adds', () => {
    const result = chatReplySchema.parse({ ...valid, confidence: 0.9 });

    expect(result).toEqual(valid);
  });
});

describe('chatReplySchema: refused answers', () => {
  it.each([
    ['a category that does not exist', { category: 'astronomy' }],
    ['a category in French', { category: 'Plomberie' }],
    ['an unknown urgency', { urgency: 'critical' }],
    ['an unknown action', { action: 'book_now' }],
    ['an unknown language', { language: 'es' }],
    ['an empty reply', { reply: '' }],
    ['a reply of only spaces', { reply: '   ' }],
    ['a reply that is too long', { reply: 'a'.repeat(MAX_REPLY_LENGTH + 1) }],
    ['a reply that is not a text', { reply: 42 }],
  ])('refuses %s', (_label, change) => {
    expect(chatReplySchema.safeParse({ ...valid, ...change }).success).toBe(false);
  });

  it.each(['reply', 'category', 'urgency', 'action', 'language'])('refuses a missing %s', (key) => {
    const rest: Record<string, unknown> = { ...valid };
    delete rest[key];

    expect(chatReplySchema.safeParse(rest).success).toBe(false);
  });

  it('accepts a reply of exactly the maximum length', () => {
    const result = chatReplySchema.safeParse({ ...valid, reply: 'a'.repeat(MAX_REPLY_LENGTH) });

    expect(result.success).toBe(true);
  });

  it.each(['suggest_providers', 'open_booking'])('refuses %s without a category', (action) => {
    const result = chatReplySchema.safeParse({ ...valid, category: null, action });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['category']);
  });

  it('refuses ask_more with a category', () => {
    const result = chatReplySchema.safeParse({ ...valid, action: 'ask_more' });

    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual(['category']);
  });

  it.each([null, undefined, 'text', 42, []])('refuses %j (not an object)', (value) => {
    expect(chatReplySchema.safeParse(value).success).toBe(false);
  });
});

describe('chatReplyJsonSchema (sent to Gemini)', () => {
  const schema = chatReplyJsonSchema as {
    type: string;
    required: string[];
    properties: Record<string, Record<string, unknown>>;
  };

  it('describes an object with the five fields, all required', () => {
    expect(schema.type).toBe('object');
    expect(Object.keys(schema.properties).sort()).toEqual(
      ['action', 'category', 'language', 'reply', 'urgency'].sort(),
    );
    expect([...schema.required].sort()).toEqual(
      ['action', 'category', 'language', 'reply', 'urgency'].sort(),
    );
  });

  it('lists the same values as the zod schema', () => {
    expect(schema.properties.urgency.enum).toEqual([...URGENCIES]);
    expect(schema.properties.action.enum).toEqual([...ACTIONS]);
    expect(schema.properties.language.enum).toEqual([...LANGUAGES]);
  });

  it('allows a category from the list or null', () => {
    const options = schema.properties.category.anyOf as Record<string, unknown>[];

    expect(options).toContainEqual({ type: 'string', enum: [...CATEGORY_SLUGS] });
    expect(options).toContainEqual({ type: 'null' });
  });

  it('has no $schema keyword and is plain JSON', () => {
    expect('$schema' in schema).toBe(false);
    expect(JSON.parse(JSON.stringify(schema))).toEqual(schema);
  });
});
