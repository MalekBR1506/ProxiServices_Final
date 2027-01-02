import { describe, expect, it, vi } from 'vitest';

// Only the pure functions are tested here: the database is not used.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

import { needMatchesTrade, type CoveredTrade } from '../../lib/unmet-needs/cover';
import { groupNeeds } from '../../lib/unmet-needs/list';
import { NEED_GOVERNORATES } from '../../lib/unmet-needs/governorates';
import { needKeyword, normalizeNeed } from '../../lib/unmet-needs/normalize';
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
    ['a place that is not a governorate', { text: 'x', governorate: 'Paris' }],
    ['an empty keyword', { text: 'x', keyword: ' ' }],
    ['a keyword over 100 characters', { text: 'x', keyword: 'a'.repeat(101) }],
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
    keyword: needKeyword(text),
    governorate,
    status,
    createdAt: new Date(Date.UTC(2026, 11, day)),
  });

  it('leaves out a need whose text and keyword were erased (deleted account)', () => {
    const erased = { ...row('Maçon', 'OPEN', 3), text: '', keyword: '' };
    const [group, ...others] = groupNeeds([
      row('Maçon', 'OPEN', 1),
      row('macon', 'OPEN', 2),
      erased,
    ]);
    expect(others).toEqual([]);
    expect(group.count).toBe(2);
    expect(group.samples).not.toContain('');
    expect(group.samples.length).toBeGreaterThan(0);
  });

  it('groups the same need written in different ways and counts it', () => {
    const groups = groupNeeds([
      row('Maçon', 'OPEN', 1),
      row('macon', 'OPEN', 2),
      row('MACON', 'OPEN', 3),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ keyword: 'macon', count: 3, openCount: 3, status: 'OPEN' });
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

    expect(groups.map((group) => group.keyword)).toEqual(['magicien', 'apiculteur', 'piscine']);
    expect(groups.map((group) => group.status)).toEqual(['OPEN', 'OPEN', 'COVERED']);
  });

  it('is OPEN while one need of the group is still open', () => {
    const [group] = groupNeeds([row('x y', 'COVERED', 1), row('x y', 'OPEN', 2)]);

    expect(group).toMatchObject({ status: 'OPEN', count: 2, openCount: 1 });
  });

  it('gives up to 2 different texts, the newest first', () => {
    const [group] = groupNeeds([
      row('Macon', 'OPEN', 1),
      row('maçon', 'OPEN', 2),
      row('maçon', 'OPEN', 3),
      row('MACON', 'OPEN', 4),
    ]);

    expect(group.samples).toEqual(['MACON', 'maçon']);
  });

  it('counts the governorates', () => {
    const [group] = groupNeeds([
      row('Macon', 'OPEN', 1, 'Tunis'),
      row('maçon', 'OPEN', 2, 'Ariana'),
      row('maçon', 'OPEN', 3, 'Ariana'),
    ]);

    expect(group.governorates).toEqual([
      { name: 'Ariana', count: 2 },
      { name: 'Tunis', count: 1 },
    ]);
  });

  it('is empty without needs', () => {
    expect(groupNeeds([])).toEqual([]);
  });
});

describe('needKeyword', () => {
  it.each([
    ['je cherche un pisciniste', 'pisciniste'],
    ["j'ai besoin d'un plombier", 'plombier'],
    ["Je cherche une femme de ménage pour l'été", 'femme'],
    ['plombier chez Sami rue de Marseille', 'plombier'],
    ['i want a magician', 'magician'],
    ['I need someone for my roof', 'roof'],
    ['n7eb 7added', '7added'],
    ['nheb nlawej 3la bannay', 'bannay'],
    ['l kouba ma t7elch', 'kouba'],
    ['نحب بنّاي', 'بناي'],
  ])('takes the keyword of "%s"', (text, keyword) => {
    expect(needKeyword(text)).toBe(keyword);
  });

  it('keeps the spelling of the client (no translation, no correction)', () => {
    expect(needKeyword('n7eb zrrrb4a')).toBe('zrrrb4a');
  });

  it('keeps the first word when only stop words are left', () => {
    expect(needKeyword('je cherche')).toBe('je');
  });

  it('uses the keyword of the chatbot when it gives one', () => {
    expect(needKeyword('je cherche un truc pour mon bassin', 'Bassin')).toBe('bassin');
  });

  it('is at most 100 characters', () => {
    expect(needKeyword('mot '.repeat(60)).length).toBeLessThanOrEqual(100);
  });
});

describe('the governorates', () => {
  it('are the 24 of Tunisia, with no duplicate', () => {
    expect(NEED_GOVERNORATES).toHaveLength(24);
    expect(new Set(NEED_GOVERNORATES).size).toBe(24);
  });
});
