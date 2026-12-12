import { greetingFor } from '@/components/home/format';
import { getHomeStrings, homeStringsByLocale, tradesStrings } from '@/components/home/strings';
import { searchScreenStrings } from '@/components/search/screen-strings';
import { searchStrings } from '@/components/search/strings';
import type { AppLocale } from '@/lib/locale';

const locales: AppLocale[] = ['fr', 'en', 'ar'];

// Every text key (with its path), so the three languages can be compared.
function paths(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix];
  if (Array.isArray(value)) return value.flatMap((item, i) => paths(item, `${prefix}[${i}]`));
  if (typeof value === 'object' && value !== null) {
    return Object.entries(value).flatMap(([key, item]) =>
      paths(item, prefix === '' ? key : `${prefix}.${key}`),
    );
  }
  return [];
}

function texts(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (typeof value === 'object' && value !== null) return Object.values(value).flatMap(texts);
  return [];
}

describe.each([
  ['home', homeStringsByLocale],
  ['trades rail', tradesStrings],
  ['editorial rail and cards', searchStrings],
  ['search screen', searchScreenStrings],
])('the %s texts', (_name, strings) => {
  it('exist in French, English and Arabic with the same keys', () => {
    const reference = paths(strings.fr);
    expect(paths(strings.en)).toEqual(reference);
    expect(paths(strings.ar)).toEqual(reference);
  });

  it('are never empty', () => {
    for (const locale of locales) {
      for (const text of texts(strings[locale])) expect(text.trim()).not.toBe('');
    }
  });
});

describe('the home texts', () => {
  it('Arabic texts are written in Arabic letters', () => {
    const { greetingMorning, greetingEvening, trustTitle } = homeStringsByLocale.ar;
    for (const text of [greetingMorning, greetingEvening, trustTitle]) {
      expect(text).toMatch(/[؀-ۿ]/);
    }
  });

  it('getHomeStrings gives the texts of the asked language', () => {
    expect(getHomeStrings('en').findCraftsman).toBe('Find an artisan');
    expect(getHomeStrings('fr').findCraftsman).toBe('Trouver un artisan');
  });

  it('the greeting follows the language, and is French by default', () => {
    expect(greetingFor(9)).toBe('Bonjour');
    expect(greetingFor(9, 'en')).toBe('Good morning');
    expect(greetingFor(20, 'en')).toBe('Good evening');
    expect(greetingFor(9, 'ar')).toBe('صباح الخير');
    expect(greetingFor(20, 'ar')).toBe('مساء الخير');
  });
});
