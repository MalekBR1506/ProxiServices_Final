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

describe('the trust section', () => {
  it.each(locales)('shows no number in %s: the app has no real figure to show', (locale) => {
    const { trustTitle, trustLead, trustIdentity, trustReviews, trustPrice } =
      homeStringsByLocale[locale];
    for (const text of [trustTitle, trustLead, trustIdentity, trustReviews, trustPrice]) {
      expect(text).not.toMatch(/[0-9\u0660-\u0669]/);
    }
  });

  it.each(locales)('promises no identity or diploma check in %s: nobody checks them', (locale) => {
    const { trustTitle, trustLead, trustIdentity, trustReviews, trustPrice } =
      homeStringsByLocale[locale];
    for (const text of [trustTitle, trustLead, trustIdentity, trustReviews, trustPrice]) {
      expect(text).not.toMatch(/identit|dipl[oô]m|contrôl|الهوية|الشهادات/i);
    }
  });

  it('uses the wording the team chose', () => {
    expect(homeStringsByLocale.fr.trustIdentity).toBe('Artisans approuvés un par un');
    expect(homeStringsByLocale.fr.trustReviews).toBe('Avis de vrais clients');
  });
});

describe('the home texts', () => {
  it('Arabic texts are written in Arabic letters', () => {
    const { greeting, trustTitle } = homeStringsByLocale.ar;
    for (const text of [greeting, trustTitle]) {
      expect(text).toMatch(/[\u0600-\u06FF]/);
    }
  });

  it('getHomeStrings gives the texts of the asked language', () => {
    expect(getHomeStrings('en').findCraftsman).toBe('Find an artisan');
    expect(getHomeStrings('fr').findCraftsman).toBe('Trouver un artisan');
  });

  it('the greeting is neutral: not tied to a time of day', () => {
    expect(homeStringsByLocale.fr.greeting).toBe('Bonjour');
    expect(homeStringsByLocale.en.greeting).toBe('Hello');
    expect(homeStringsByLocale.ar.greeting).toBe('مرحبًا');
  });
});
