import { describe, expect, it, vi } from 'vitest';

// Only the pure functions are tested here: the database is not used.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { needMatchesTrade, type CoveredTrade } from '../../lib/unmet-needs/cover';
import { groupNeeds } from '../../lib/unmet-needs/list';
import { normalizeNeed } from '../../lib/unmet-needs/normalize';
import { createNeedSchema, NEED_MAX_LENGTH } from '../../lib/validation/needs';

const GARDENING: CoveredTrade = {
  slug: 'gardening',
  nameFr: 'Jardinage',
  nameAr: 'بستنة',
  nameEn: 'Gardening',
};
const POOL: CoveredTrade = {
  slug: 'pool-care',
  nameFr: 'Entretien de piscine',
  nameAr: 'صيانة المسابح',
  nameEn: 'Pool care',
};

describe('normalizeNeed', () => {
  it('ignores case, accents, punctuation and extra spaces', () => {
    expect(normalizeNeed('  Maçon!!  ')).toBe(normalizeNeed('macon'));
    expect(normalizeNeed('JARDINIER')).toBe(normalizeNeed('jardinier'));
  });

  it('is empty for a text with no letter', () => {
    expect(normalizeNeed('123 ???')).toBe('123');
    expect(normalizeNeed('???')).toBe('');
  });
});

describe('createNeedSchema', () => {
  it('trims the text and accepts a governorate or none', () => {
    expect(createNeedSchema.parse({ text: '  jardinier ' })).toEqual({ text: 'jardinier' });
    expect(createNeedSchema.parse({ text: 'x', governorate: 'Ariana' }).governorate).toBe('Ariana');
    expect(createNeedSchema.parse({ text: 'x', governorate: null }).governorate).toBeNull();
  });

  it.each([
    ['an empty text', { text: '   ' }],
    ['a text over 200 characters', { text: 'a'.repeat(NEED_MAX_LENGTH + 1) }],
    ['a text that is not a string', { text: 5 }],
    ['an unknown field', { text: 'x', clientId: 'someone' }],
    ['an empty governorate', { text: 'x', governorate: ' ' }],
  ])('refuses %s', (_name, body) => {
    expect(createNeedSchema.safeParse(body).success).toBe(false);
  });

  it('accepts exactly 200 characters', () => {
    expect(createNeedSchema.safeParse({ text: 'a'.repeat(NEED_MAX_LENGTH) }).success).toBe(true);
  });
});

describe('needMatchesTrade', () => {
  it('matches the name of the trade in any language, and its slug', () => {
    expect(needMatchesTrade(normalizeNeed('Jardinage'), GARDENING)).toBe(true);
    expect(needMatchesTrade(normalizeNeed('بستنة'), GARDENING)).toBe(true);
    expect(needMatchesTrade(normalizeNeed('gardening'), GARDENING)).toBe(true);
    expect(needMatchesTrade(normalizeNeed('pool care'), POOL)).toBe(true);
    expect(needMatchesTrade(normalizeNeed('pool-care'), POOL)).toBe(true);
  });

  it('matches a need that holds the name as whole words', () => {
    expect(needMatchesTrade(normalizeNeed('je cherche jardinage urgent'), GARDENING)).toBe(true);
  });

  it('matches the keywords of the chatbot, derja included', () => {
    expect(needMatchesTrade(normalizeNeed('jnina'), GARDENING)).toBe(true);
    expect(needMatchesTrade(normalizeNeed('jardinier'), GARDENING)).toBe(true);
  });

  it('does not match another trade or a part of a word', () => {
    expect(needMatchesTrade(normalizeNeed('plombier'), GARDENING)).toBe(false);
    expect(needMatchesTrade(normalizeNeed('jardinageux'), GARDENING)).toBe(false);
    expect(needMatchesTrade('', GARDENING)).toBe(false);
  });
});

describe('groupNeeds', () => {
  const row = (
    text: string,
    status: 'OPEN' | 'COVERED',
    day: number,
    governorate: string | null = null,
  ) => ({
    text,
    normalizedWord: normalizeNeed(text),
    governorate,
    status,
    createdAt: new Date(Date.UTC(2026, 11, day)),
  });

  it('groups the same need written in different ways and counts it', () => {
    const groups = groupNeeds([
      row('Maçon', 'OPEN', 1),
      row('macon', 'OPEN', 2),
      row('MACON', 'OPEN', 3),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ word: 'macon', count: 3, openCount: 3, status: 'OPEN' });
    expect(groups[0].lastAskedAt).toEqual(new Date(Date.UTC(2026, 11, 3)));
  });

  it('puts the OPEN groups first, the most asked first, then the COVERED ones', () => {
    const groups = groupNeeds([
      row('piscine', 'COVERED', 1),
      row('piscine', 'COVERED', 2),
      row('apiculteur', 'OPEN', 3),
      row('magicien', 'OPEN', 4),
      row('magicien', 'OPEN', 5),
    ]);

    expect(groups.map((group) => group.word)).toEqual(['magicien', 'apiculteur', 'piscine']);
    expect(groups.map((group) => group.status)).toEqual(['OPEN', 'OPEN', 'COVERED']);
  });

  it('is OPEN while one need of the group is still open', () => {
    const [group] = groupNeeds([row('x y', 'COVERED', 1), row('x y', 'OPEN', 2)]);

    expect(group).toMatchObject({ status: 'OPEN', count: 2, openCount: 1 });
  });

  it('counts the governorates and keeps the commonest way of writing as the example', () => {
    const [group] = groupNeeds([
      row('Macon', 'OPEN', 1, 'Tunis'),
      row('maçon', 'OPEN', 2, 'Ariana'),
      row('maçon', 'OPEN', 3, 'Ariana'),
    ]);

    expect(group.example).toBe('maçon');
    expect(group.governorates).toEqual([
      { name: 'Ariana', count: 2 },
      { name: 'Tunis', count: 1 },
    ]);
  });

  it('is empty without needs', () => {
    expect(groupNeeds([])).toEqual([]);
  });
});
