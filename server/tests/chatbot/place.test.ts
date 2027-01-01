import { describe, expect, it } from 'vitest';

import {
  GOVERNORATE_CODES,
  placeLine,
  placeVariant,
  searchPosition,
  type PlaceVariant,
} from '../../lib/chatbot/place';

const BEN_AROUS = { lat: 36.7531, lng: 10.2189 };
const VARIANTS: PlaceVariant[] = ['fr', 'en', 'ar', 'derjaLatin', 'derjaArabic'];

describe('the place line', () => {
  it('says the governorate in one line in the derja of the client', () => {
    expect(placeLine(BEN_AROUS, 'derjaLatin')).toEqual({
      governorate: 'BEN_AROUS',
      name: 'Ben Arous',
      text: 'Fi Ben Arous, sa7 ?',
      changeLabel: 'Beddel',
    });
  });

  it.each(VARIANTS)('has a text and a short chip label in %s', (variant) => {
    const line = placeLine(BEN_AROUS, variant);
    expect(line).not.toBeNull();
    expect(line?.text).toContain(line?.name);
    expect(line?.changeLabel.length).toBeLessThanOrEqual(30);
  });

  it('writes the Arabic name for Arabic letters and the French name for Latin ones', () => {
    expect(placeLine(BEN_AROUS, 'ar')?.name).toBe('بن عروس');
    expect(placeLine(BEN_AROUS, 'derjaArabic')?.name).toBe('بن عروس');
    expect(placeLine(BEN_AROUS, 'en')?.name).toBe('Ben Arous');
    expect(placeLine({ lat: 34.74, lng: 10.76 }, 'fr')?.name).toBe('Sfax');
  });

  it('is null without a position or outside Tunisia', () => {
    expect(placeLine(undefined, 'fr')).toBeNull();
    expect(placeLine({ lat: 48.85, lng: 2.35 }, 'fr')).toBeNull();
  });
});

describe('searchPosition', () => {
  it('uses the saved position first, then the capital of the chosen governorate', () => {
    expect(searchPosition(BEN_AROUS, 'SFAX')).toEqual(BEN_AROUS);
    const sfax = searchPosition(undefined, 'SFAX');
    expect(sfax?.lat).toBeGreaterThan(34);
    expect(sfax?.lat).toBeLessThan(35.2);
    expect(searchPosition(undefined, undefined)).toBeUndefined();
  });

  it('knows the 24 governorates', () => {
    expect(GOVERNORATE_CODES).toHaveLength(24);
  });
});

describe('placeVariant', () => {
  it('follows the language, and the letters of the reply for derja', () => {
    expect(placeVariant('fr', 'x')).toBe('fr');
    expect(placeVariant('derja', 'Hethom el plombiers')).toBe('derjaLatin');
    expect(placeVariant('derja', 'هاو الحرفاء')).toBe('derjaArabic');
  });
});
