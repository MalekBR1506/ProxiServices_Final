import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import { bookingNumberSpoken, bookingNumberText } from '@/lib/booking-number';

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
