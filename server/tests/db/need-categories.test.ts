import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { categories } from '../../prisma/data/categories';
import { needCategories } from '../../prisma/data/need-categories';

// R30: the "Petits travaux" trade of the seed (prisma/data/need-categories.ts).

describe('the "Petits travaux" trade', () => {
  it('has its names in French, Arabic and English and an Ionicons icon', () => {
    expect(needCategories).toEqual([
      {
        slug: 'small-jobs',
        nameFr: 'Petits travaux',
        nameAr: 'أشغال صغيرة',
        nameEn: 'Small jobs',
        icon: 'construct',
      },
    ]);
    for (const category of needCategories) {
      expect(category.nameAr).toMatch(/[\u0600-\u06FF]/);
      expect(category.slug).toMatch(/^[a-z]+(-[a-z]+)*$/);
    }
  });

  it('does not take the slug of another trade (the seed upserts by slug)', () => {
    const slugs = [...categories, ...needCategories].map((category) => category.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('is upserted by the seed with the other trades, and nothing is deleted', () => {
    const seed = readFileSync(new URL('../../prisma/seed.ts', import.meta.url), 'utf8');
    expect(seed).toContain("from './data/need-categories'");
    expect(seed).toMatch(/\[\.\.\.categories, \.\.\.needCategories\]/);
    expect(seed).toMatch(/prisma\.category\.upsert\(\{\s*where: \{ slug \}/);
    expect(seed).not.toMatch(/\.delete(Many)?\(|TRUNCATE/i);
  });
});
