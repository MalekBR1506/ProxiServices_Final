import {
  categoryName,
  pluralForm,
  providerCountLabel,
  type Category,
} from '@/components/home/trades';
import { tradesStrings } from '@/components/home/strings';
import { pickLocale } from '@/lib/locale';

const plumbing: Category = {
  id: 'c1',
  slug: 'plumbing',
  nameFr: 'Plomberie',
  nameAr: 'سباكة',
  nameEn: 'Plumbing',
  icon: 'water',
  providerCount: 12,
};

describe('categoryName', () => {
  it('gives the name in the language of the app', () => {
    expect(categoryName(plumbing, 'fr')).toBe('Plomberie');
    expect(categoryName(plumbing, 'ar')).toBe('سباكة');
    expect(categoryName(plumbing, 'en')).toBe('Plumbing');
  });
});

describe('providerCountLabel', () => {
  it('writes the plural in French: "N artisans proches"', () => {
    expect(providerCountLabel(12, 'fr')).toBe('12 artisans proches');
    expect(providerCountLabel(2, 'fr')).toBe('2 artisans proches');
  });

  it('writes the singular for 1: "1 artisan proche"', () => {
    expect(providerCountLabel(1, 'fr')).toBe('1 artisan proche');
    expect(providerCountLabel(1, 'en')).toBe('1 artisan nearby');
  });

  it('says that there is nobody for 0', () => {
    expect(providerCountLabel(0, 'fr')).toBe('Aucun artisan proche');
    expect(providerCountLabel(0, 'en')).toBe('No artisans nearby');
  });

  it('writes English', () => {
    expect(providerCountLabel(9, 'en')).toBe('9 artisans nearby');
  });

  it('follows the Arabic plural forms (1, 2, 3 to 10, 11 and more)', () => {
    expect(providerCountLabel(0, 'ar')).toBe('لا يوجد حرفيون قريبون');
    expect(providerCountLabel(1, 'ar')).toBe('حرفي واحد قريب');
    expect(providerCountLabel(2, 'ar')).toBe('حرفيان قريبان');
    expect(providerCountLabel(7, 'ar')).toBe('7 حرفيين قريبين');
    expect(providerCountLabel(11, 'ar')).toBe('11 حرفيًا قريبًا');
    expect(providerCountLabel(103, 'ar')).toBe('103 حرفيين قريبين');
  });
});

describe('pluralForm', () => {
  it('only French and English tell 0, 1 and the rest', () => {
    expect(['fr', 'en'].map((l) => pluralForm(2, l as 'fr' | 'en'))).toEqual(['other', 'other']);
    expect(pluralForm(2, 'ar')).toBe('two');
  });
});

describe('tradesStrings', () => {
  it('has the same keys in French, Arabic and English, and {n} in the plural texts', () => {
    const keys = (value: object) => Object.keys(value).sort();
    expect(keys(tradesStrings.ar)).toEqual(keys(tradesStrings.fr));
    expect(keys(tradesStrings.en)).toEqual(keys(tradesStrings.fr));
    for (const locale of ['fr', 'ar', 'en'] as const) {
      expect(keys(tradesStrings[locale].count)).toEqual(['few', 'one', 'other', 'two', 'zero']);
      expect(tradesStrings[locale].count.other).toContain('{n}');
    }
  });
});

describe('pickLocale', () => {
  it('maps the phone language to fr, ar or en, with French as the default', () => {
    expect(pickLocale('ar-TN')).toBe('ar');
    expect(pickLocale('en-US')).toBe('en');
    expect(pickLocale('fr-FR')).toBe('fr');
    expect(pickLocale('de-DE')).toBe('fr');
    expect(pickLocale('AR')).toBe('ar');
    expect(pickLocale('en_GB')).toBe('en');
    expect(pickLocale(undefined)).toBe('fr');
    expect(pickLocale('')).toBe('fr');
  });
});
