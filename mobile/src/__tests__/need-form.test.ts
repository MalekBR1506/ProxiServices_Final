import {
  checkNeed,
  governorateOptions,
  needBody,
  needErrorKey,
  needStartText,
  NEED_GOVERNORATES,
  NEED_TEXT_MAX,
  NEEDS_PATH,
  offerNeed,
} from '@/components/search/need-form';
import { searchScreenStrings } from '@/components/search/screen-strings';

import { NEED_GOVERNORATES as SERVER_GOVERNORATES } from '../../../server/lib/unmet-needs/governorates';

// R30: "Je ne trouve pas mon besoin", the link of the empty search and its short form.

describe('the link of the empty search', () => {
  it('shows only when the search answered and found nobody', () => {
    expect(offerNeed({ items: [], loading: false, error: false })).toBe(true);
    expect(offerNeed({ items: [{ id: 'p1' }], loading: false, error: false })).toBe(false);
    // Still loading, a failed search, or no answer yet: no link.
    expect(offerNeed({ items: [], loading: true, error: false })).toBe(false);
    expect(offerNeed({ items: [], loading: false, error: true })).toBe(false);
    expect(offerNeed({ items: null, loading: false, error: false })).toBe(false);
  });

  it('opens the form with what the client typed in the search', () => {
    expect(needStartText('  fixer une étagère ')).toBe('fixer une étagère');
    expect(needStartText('x'.repeat(250))).toHaveLength(NEED_TEXT_MAX);
    expect(needStartText('')).toBe('');
  });
});

describe('the form', () => {
  it('asks for the need in the client’s own words, with the rules of the server', () => {
    expect(checkNeed('')).toBe('empty');
    expect(checkNeed('   ')).toBe('empty');
    expect(checkNeed('x'.repeat(201))).toBe('tooLong');
    expect(checkNeed('?!...')).toBe('noLetter');
    expect(checkNeed('fixer une étagère')).toBeNull();
    expect(checkNeed('n7eb wa7ed ysalla7li el bab')).toBeNull();
    expect(checkNeed('نحب واحد يصلحلي الباب')).toBeNull();
    expect(checkNeed('x'.repeat(200))).toBeNull();
  });

  it('sends the text as written (trimmed) and the governorate, or null without one', () => {
    expect(NEEDS_PATH).toBe('/api/needs');
    expect(needBody('  je cherche un maçon ', 'Ariana')).toEqual({
      text: 'je cherche un maçon',
      governorate: 'Ariana',
    });
    expect(needBody('poser des rideaux', null)).toEqual({
      text: 'poser des rideaux',
      governorate: null,
    });
  });

  it('offers the 24 governorates with the exact French names the server accepts', () => {
    expect(NEED_GOVERNORATES.map((governorate) => governorate.value)).toEqual([
      ...SERVER_GOVERNORATES,
    ]);
  });

  it('names the governorates in the language of the app, and sends the French name', () => {
    const ar = governorateOptions('ar');
    expect(ar).toHaveLength(24);
    expect(ar.find((option) => option.value === 'Gabès')?.label).toBe('قابس');
    expect(governorateOptions('en').find((option) => option.value === 'Le Kef')?.label).toBe('Kef');
    expect(governorateOptions('fr').find((option) => option.value === 'Béja')?.label).toBe('Béja');
    for (const option of ar) expect(option.label).toMatch(/[\u0600-\u06FF]/);
  });

  it('explains each error of the route', () => {
    expect(needErrorKey('NETWORK_ERROR')).toBe('network');
    expect(needErrorKey('UNAUTHENTICATED')).toBe('login');
    expect(needErrorKey('FORBIDDEN')).toBe('clientsOnly');
    expect(needErrorKey('RATE_LIMITED')).toBe('tooMany');
    expect(needErrorKey('VALIDATION_ERROR')).toBe('invalid');
    expect(needErrorKey('INTERNAL_ERROR')).toBe('other');
  });
});

describe('the texts of the need', () => {
  const flatten = (value: unknown, path = ''): [string, string][] =>
    typeof value === 'string'
      ? [[path, value]]
      : Object.entries(value as Record<string, unknown>).flatMap(([key, inner]) =>
          flatten(inner, path ? `${path}.${key}` : key),
        );

  it('has every text in French, Arabic and English, the Arabic in Arabic letters', () => {
    const fr = flatten(searchScreenStrings.fr.need);
    const ar = flatten(searchScreenStrings.ar.need);
    const en = flatten(searchScreenStrings.en.need);
    expect(ar.map(([path]) => path)).toEqual(fr.map(([path]) => path));
    expect(en.map(([path]) => path)).toEqual(fr.map(([path]) => path));
    for (const [, text] of [...fr, ...ar, ...en]) expect(text.trim()).not.toBe('');
    for (const [path, text] of ar) {
      expect({ path, arabic: /[\u0600-\u06FF]/.test(text) }).toEqual({ path, arabic: true });
    }
    expect(searchScreenStrings.fr.needLink).toBe('Je ne trouve pas mon besoin');
    expect(searchScreenStrings.ar.needLink).toMatch(/[\u0600-\u06FF]/);
  });

  it('has a message for each problem and each error key', () => {
    for (const locale of ['fr', 'ar', 'en'] as const) {
      const { problems, errors } = searchScreenStrings[locale].need;
      expect(Object.keys(problems).sort()).toEqual(['empty', 'noLetter', 'tooLong']);
      expect(Object.keys(errors).sort()).toEqual(
        ['clientsOnly', 'invalid', 'login', 'network', 'other', 'tooMany'].sort(),
      );
    }
  });
});
