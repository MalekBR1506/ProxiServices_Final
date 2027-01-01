import i18n from '@/i18n';
import {
  formatDate,
  formatNumber,
  formatPrice,
  formatPriceRange,
  formatRelativeDate,
} from '@/lib/format';

const NBSP = ' ';
// Spaces of a number differ between ICU versions (no-break, narrow no-break): compare without them.
const flat = (text: string) => text.replace(/[\s  ]/g, '');
const ARABIC = /[؀-ۿ]/;

const NOW = new Date(2026, 11, 6, 14, 0, 0);
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();

afterEach(async () => {
  await i18n.changeLanguage('fr');
});

describe('formatPrice', () => {
  it('French: the number, a no-break space and "DT"', () => {
    expect(formatPrice(45, 'fr')).toBe(`45${NBSP}DT`);
    expect(formatPrice(45.5, 'fr')).toMatch(/^45,5\sDT$/);
    expect(flat(formatPrice(1234.5, 'fr'))).toBe('1234,5DT');
  });

  it('English: a decimal point, a comma between thousands, "DT"', () => {
    expect(formatPrice(45, 'en')).toBe(`45${NBSP}DT`);
    expect(formatPrice(1234.5, 'en')).toBe(`1,234.5${NBSP}DT`);
  });

  it('Arabic: the unit comes from ar.json and is written in Arabic', () => {
    const text = formatPrice(45, 'ar');

    expect(text).toContain('45');
    expect(text).toContain('د.ت');
    expect(text).not.toContain('DT');
  });

  it('follows the current language when none is given', async () => {
    await i18n.changeLanguage('en');
    expect(formatPrice(1234.5)).toBe(`1,234.5${NBSP}DT`);
  });

  it('rounds to two decimals at most and keeps whole prices whole', () => {
    expect(formatPrice(10, 'en')).toBe(`10${NBSP}DT`);
    expect(formatPrice(10.256, 'en')).toBe(`10.26${NBSP}DT`);
  });

  it('accepts a decimal sent as text by the API', () => {
    expect(formatPrice('45.50', 'en')).toBe(`45.5${NBSP}DT`);
  });

  it.each([NaN, Infinity, -5, 'abc', '', '  ', null, undefined, {}, []])(
    'is empty and does not throw for %p',
    (value) => {
      for (const language of ['fr', 'ar', 'en'] as const) {
        expect(formatPrice(value, language)).toBe('');
      }
    },
  );
});

describe('formatNumber', () => {
  it('is empty for an invalid number', () => {
    expect(formatNumber('x', 'fr')).toBe('');
  });
});

describe('formatPriceRange', () => {
  it('writes the unit once, in each language', () => {
    expect(formatPriceRange(45, 80, 'fr')).toBe(`45${NBSP}–${NBSP}80${NBSP}DT`);
    expect(formatPriceRange(45, 80, 'en')).toBe(`45${NBSP}–${NBSP}80${NBSP}DT`);
    const arabic = formatPriceRange(45, 80, 'ar');
    expect(arabic).toContain('45');
    expect(arabic).toContain('80');
    expect(arabic).toContain('د.ت');
    expect(arabic.match(/د\.ت/g)).toHaveLength(1);
  });

  it('is one price when both ends are the same, and orders the ends', () => {
    expect(formatPriceRange(50, 50, 'en')).toBe(formatPrice(50, 'en'));
    expect(formatPriceRange(80, 45, 'en')).toBe(formatPriceRange(45, 80, 'en'));
  });

  it('keeps the valid end when the other one is not valid, and is empty when both are not', () => {
    expect(formatPriceRange(45, null, 'en')).toBe(formatPrice(45, 'en'));
    expect(formatPriceRange('x', 80, 'en')).toBe(formatPrice(80, 'en'));
    expect(formatPriceRange(NaN, undefined, 'fr')).toBe('');
    expect(formatPriceRange(-1, -2, 'ar')).toBe('');
  });
});

describe('formatDate', () => {
  const date = new Date(2026, 11, 4, 9, 0);

  it('French: day and short month, like the history before', () => {
    expect(formatDate(date, 'fr')).toBe('4 déc.');
    expect(formatDate(new Date(2026, 0, 2), 'fr')).toBe('2 janv.');
    expect(formatDate(new Date(2025, 11, 31), 'fr', { year: true })).toBe('31 déc. 2025');
  });

  it('English: the same date in English', () => {
    expect(formatDate(date, 'en')).toBe('Dec 4');
    expect(formatDate(date, 'en', { year: true })).toBe('Dec 4, 2026');
  });

  it('Arabic: Arabic month name, written with the day', () => {
    const text = formatDate(date, 'ar');

    expect(text).toMatch(ARABIC);
    expect(text).toContain('4');
    expect(formatDate(date, 'ar', { year: true })).toContain('2026');
  });

  it('takes an ISO text, a Date or a timestamp', () => {
    expect(formatDate(date.toISOString(), 'en')).toBe('Dec 4');
    expect(formatDate(date.getTime(), 'en')).toBe('Dec 4');
  });

  it.each(['not a date', '', NaN, null, undefined, {}, new Date('x')])(
    'is empty and does not throw for %p',
    (value) => {
      for (const language of ['fr', 'ar', 'en'] as const) {
        expect(formatDate(value, language)).toBe('');
        expect(formatRelativeDate(value, language, NOW)).toBe('');
      }
    },
  );
});

describe('formatRelativeDate', () => {
  it('French: the texts the history had before', () => {
    expect(formatRelativeDate(ago(10_000), 'fr', NOW)).toBe("à l'instant");
    expect(formatRelativeDate(ago(5 * 60_000), 'fr', NOW)).toBe('il y a 5 min');
    expect(formatRelativeDate(ago(3 * 3_600_000), 'fr', NOW)).toBe('il y a 3 h');
    expect(formatRelativeDate(new Date(2026, 11, 5, 23, 50), 'fr', NOW)).toBe('hier');
    expect(formatRelativeDate(new Date(2026, 11, 4, 9), 'fr', NOW)).toBe('4 déc.');
  });

  it('English', () => {
    expect(formatRelativeDate(ago(10_000), 'en', NOW)).toBe('just now');
    expect(formatRelativeDate(ago(5 * 60_000), 'en', NOW)).toBe('5 min ago');
    expect(formatRelativeDate(ago(3 * 3_600_000), 'en', NOW)).toBe('3 h ago');
    expect(formatRelativeDate(new Date(2026, 11, 5, 23, 50), 'en', NOW)).toBe('yesterday');
    expect(formatRelativeDate(new Date(2025, 11, 31, 9), 'en', NOW)).toBe('Dec 31, 2025');
  });

  it('Arabic: the plural of minutes and hours (one, two, few, many)', () => {
    expect(formatRelativeDate(ago(10_000), 'ar', NOW)).toBe('الآن');
    expect(formatRelativeDate(ago(60_000), 'ar', NOW)).toBe('قبل دقيقة');
    expect(formatRelativeDate(ago(2 * 60_000), 'ar', NOW)).toBe('قبل دقيقتين');
    expect(formatRelativeDate(ago(5 * 60_000), 'ar', NOW)).toBe('قبل 5 دقائق');
    expect(formatRelativeDate(ago(20 * 60_000), 'ar', NOW)).toBe('قبل 20 دقيقة');
    expect(formatRelativeDate(ago(3 * 3_600_000), 'ar', NOW)).toBe('قبل 3 ساعات');
    expect(formatRelativeDate(new Date(2026, 11, 5, 23, 50), 'ar', NOW)).toBe('أمس');
  });

  it('follows the current language when none is given', async () => {
    await i18n.changeLanguage('en');
    expect(formatRelativeDate(ago(5 * 60_000), undefined, NOW)).toBe('5 min ago');
  });
});
