import { describe, expect, it } from 'vitest';

import {
  foundReply,
  noneFreeReply,
  whenChips,
  whenLabel,
  whenVariant,
  WHEN_VALUES,
  type WhenVariant,
} from '../../lib/chatbot/when';

const VARIANTS: WhenVariant[] = ['fr', 'en', 'ar', 'derjaLatin', 'derjaArabic'];

describe('"Waktech ?" chips', () => {
  it('has the four answers in the derja letters of the client', () => {
    const chips = whenChips('derjaLatin');
    expect(chips.question).toBe('Waktech ?');
    expect(chips.options).toEqual([
      { id: 'now', label: 'Tawa' },
      { id: 'today', label: 'Lyoum' },
      { id: 'tomorrow', label: 'Ghodwa' },
      { id: 'flexible', label: 'Nkhayar nhar' },
    ]);
  });

  it.each(VARIANTS)('has one label for each answer in %s, short enough for a chip', (variant) => {
    const { options, question } = whenChips(variant);
    expect(question.length).toBeGreaterThan(0);
    expect(options.map((option) => option.id)).toEqual([...WHEN_VALUES]);
    for (const { label } of options) {
      expect(label.length).toBeGreaterThan(0);
      expect(label.length).toBeLessThanOrEqual(30);
    }
  });

  it('writes Arabic variants with Arabic letters and Latin variants without', () => {
    for (const variant of ['ar', 'derjaArabic'] as const) {
      for (const { label } of whenChips(variant).options) expect(label).toMatch(/[؀-ۿ]/);
    }
    for (const variant of ['fr', 'en', 'derjaLatin'] as const) {
      for (const { label } of whenChips(variant).options) expect(label).not.toMatch(/[؀-ۿ]/);
    }
  });
});

describe('whenVariant', () => {
  it('follows the language, and the letters of the reply for derja', () => {
    expect(whenVariant('fr', 'x')).toBe('fr');
    expect(whenVariant('en', 'x')).toBe('en');
    expect(whenVariant('ar', 'x')).toBe('ar');
    expect(whenVariant('derja', 'Hethom el plombiers')).toBe('derjaLatin');
    expect(whenVariant('derja', 'هاو الحرفاء')).toBe('derjaArabic');
  });
});

describe('the replies', () => {
  it.each(VARIANTS)('names the chosen time in the found reply in %s', (variant) => {
    expect(foundReply(variant, 'today').toLowerCase()).toContain(
      whenLabel(variant, 'today').toLowerCase(),
    );
  });

  it('says nobody is free and gives the nearest time, in Tunisia time', () => {
    const text = noneFreeReply('fr', 'now', new Date('2026-12-24T09:30:00.000Z'));
    expect(text).toContain("Personne n'est libre");
    expect(text).toContain('10:30');
  });

  it('says nothing is free this week when there is no time', () => {
    expect(noneFreeReply('en', 'tomorrow', null)).toContain('nothing this week');
    expect(noneFreeReply('derjaLatin', 'tomorrow', null)).toContain('Ma famma');
  });
});
