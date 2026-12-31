import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import i18n from '@/i18n';
import { bookingNumberSpoken, bookingNumberText, bookingNumberToCopy } from '@/lib/booking-number';
import { reportsPath } from '@/lib/reports';

describe('bookingNumberText', () => {
  it('writes the number after "N°", kept in order by the isolate marks', () => {
    expect(bookingNumberText('DPN-26-000123')).toBe('N° \u2066DPN-26-000123\u2069');
  });

  it('is read in groups by a screen reader', () => {
    expect(bookingNumberSpoken('DPN-26-000123')).toBe('N° DPN 26 000123');
  });
});

describe('the bookingNumber dictionary', () => {
  it('has the label in the three languages, each with the number in it', () => {
    for (const dictionary of [fr.bookingNumber, en.bookingNumber, ar.bookingNumber]) {
      expect(dictionary.label).toContain('{{number}}');
    }
  });
});

describe('the number in each language', () => {
  afterEach(async () => {
    await i18n.changeLanguage('fr');
  });

  it.each([
    ['fr', 'N°'],
    ['en', 'No.'],
    ['ar', 'رقم'],
  ])(
    'puts "%s" words before the number and never translates the number',
    async (language, word) => {
      await i18n.changeLanguage(language);
      const text = bookingNumberText('DPN-26-000123');
      expect(text).toBe(`${word} \u2066DPN-26-000123\u2069`);
      expect(text).toContain('DPN-26-000123');
    },
  );

  it('translates the copy texts', async () => {
    expect(i18n.t('bookingNumber.copy')).toBe('Copier');
    await i18n.changeLanguage('en');
    expect(i18n.t('bookingNumber.copy')).toBe('Copy');
    await i18n.changeLanguage('ar');
    expect(i18n.t('bookingNumber.copy')).toBe('نسخ');
  });
});

describe('bookingNumberToCopy', () => {
  it('is the number alone, without the word or the isolate marks', () => {
    expect(bookingNumberToCopy('DPN-26-000123')).toBe('DPN-26-000123');
    expect(bookingNumberToCopy(' DPN-26-000123 ')).toBe('DPN-26-000123');
  });
});

describe('the search of the admin reports', () => {
  it('adds the number to the path, trimmed and encoded', () => {
    expect(reportsPath('all', 1, ' DPN-26-000123 ')).toContain('&q=DPN-26-000123');
    expect(reportsPath('all', 1, '26 000')).toContain('&q=26%20000');
  });

  it('leaves it out when there is no search', () => {
    expect(reportsPath('all', 1)).not.toContain('q=');
    expect(reportsPath('all', 1, '   ')).not.toContain('q=');
  });

  it('keeps the status filter and the page next to the search', () => {
    const path = reportsPath('open', 2, '000123');
    expect(path).toContain('page=2');
    expect(path).toContain('status=OPEN');
    expect(path).toContain('q=000123');
  });
});
