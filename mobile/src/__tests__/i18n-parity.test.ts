import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';

// The three dictionaries must say the same things: a key that exists in one language and not in another
// shows the French text (or the key itself) to the people of that language. CI checks it here.

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ''): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [name, value] of Object.entries(tree)) {
    const key = prefix === '' ? name : `${prefix}.${name}`;
    if (typeof value === 'string') out[key] = value;
    else Object.assign(out, flatten(value, key));
  }
  return out;
}

// Arabic has six plural forms, French and English have two: `_zero`, `_two`, `_few` and `_many` may
// exist in Arabic only. So keys are compared without their plural ending.
const PLURAL = /_(zero|one|two|few|many|other)$/;
const base = (key: string) => key.replace(PLURAL, '');

const dictionaries = {
  fr: flatten(fr as Tree),
  ar: flatten(ar as Tree),
  en: flatten(en as Tree),
};

const bases = (language: keyof typeof dictionaries) =>
  new Set(Object.keys(dictionaries[language]).map(base));

// Texts that are the same in every language on purpose (a placeholder, a name, a symbol).
const SAME_ON_PURPOSE = new Set(['auth.emailPlaceholder']);

describe('the dictionaries fr, ar and en', () => {
  it.each([
    ['ar', 'fr'],
    ['en', 'fr'],
    ['fr', 'ar'],
    ['fr', 'en'],
  ] as const)('%s has no key that %s does not have, and the other way round', (left, right) => {
    const missing = [...bases(right)].filter((key) => !bases(left).has(key));
    expect(missing).toEqual([]);
  });

  it('has a plural text for the forms each language needs (French and English: one and other)', () => {
    for (const language of ['fr', 'en'] as const) {
      const keys = Object.keys(dictionaries[language]);
      for (const key of keys.filter((name) => name.endsWith('_one'))) {
        expect(keys).toContain(key.replace(/_one$/, '_other'));
      }
    }
    const arabic = Object.keys(dictionaries.ar);
    for (const key of arabic.filter((name) => name.endsWith('_one'))) {
      expect(arabic).toContain(key.replace(/_one$/, '_other'));
    }
  });

  it('has no empty text', () => {
    for (const [language, texts] of Object.entries(dictionaries)) {
      const empty = Object.keys(texts).filter((key) => texts[key].trim() === '');
      expect({ language, empty }).toEqual({ language, empty: [] });
    }
  });

  it('has the same {{values}} in every language for the same key', () => {
    const values = (text: string) => [...text.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1]).sort();
    const problems: string[] = [];
    for (const key of Object.keys(dictionaries.fr)) {
      for (const language of ['ar', 'en'] as const) {
        const text = dictionaries[language][key];
        if (text === undefined) continue;
        // Arabic says "one service" and "two days" in words, without the number.
        if (language === 'ar' && /_(zero|one|two)$/.test(key)) continue;
        // `count` may be left out of a plural form that says "one" in words.
        const wanted = values(dictionaries.fr[key]).filter((name) => name !== 'count');
        const got = values(text).filter((name) => name !== 'count');
        if (JSON.stringify(wanted) !== JSON.stringify(got)) problems.push(`${language}:${key}`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('has no Arabic or English text that is still the French one (more than 3 words)', () => {
    const same: string[] = [];
    for (const language of ['ar', 'en'] as const) {
      for (const [key, text] of Object.entries(dictionaries[language])) {
        const words = text.trim().split(/\s+/).length;
        if (words > 3 && text === dictionaries.fr[key] && !SAME_ON_PURPOSE.has(key)) {
          same.push(`${language}:${key}`);
        }
      }
    }
    expect(same).toEqual([]);
  });

  it('has no Arabic text written only in Latin letters, except the allowed ones', () => {
    const latin = Object.entries(dictionaries.ar)
      .filter(([key, text]) => /[A-Za-z]{3}/.test(text) && !/[\u0600-\u06FF]/.test(text))
      .map(([key]) => key)
      .filter((key) => !SAME_ON_PURPOSE.has(key));
    expect(latin).toEqual([]);
  });
});
