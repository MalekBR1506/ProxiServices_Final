import {
  DEFAULT_DISTANCE_KM,
  DISTANCE_SLIDER,
  EMPTY_FILTERS,
  PRICE_SLIDER,
  RATING_SLIDER,
  buildProvidersPath,
  priceParams,
  type SearchFilters,
} from '@/components/search/filters';
import { searchScreenStrings } from '@/components/search/screen-strings';
import {
  distanceValue,
  priceRangeLabel,
  priceValue,
  ratingValue,
} from '@/components/search/slider-values';
import { snap } from '@/components/slider/slider-math';

// R26: the distance, rating and price sliders of the search, and what they send to the server.

const fr = searchScreenStrings.fr;
const ar = searchScreenStrings.ar;
const en = searchScreenStrings.en;
const point = { lat: 36.8, lng: 10.18 };
const base = { filters: EMPTY_FILTERS, query: '', point: null };
const path = (filters: Partial<SearchFilters>, withPoint = false) =>
  buildProvidersPath({
    ...base,
    filters: { ...EMPTY_FILTERS, ...filters },
    point: withPoint ? point : null,
  });

describe('the bounds of the sliders (the card of R26)', () => {
  it('rating 1 to 5 by 0.5, distance 1 to 50 km (10 by default), price with two ends', () => {
    expect(RATING_SLIDER).toEqual({ min: 1, max: 5, step: 0.5 });
    expect(DISTANCE_SLIDER).toEqual({ min: 1, max: 50, step: 1 });
    expect(DEFAULT_DISTANCE_KM).toBe(10);
    expect(PRICE_SLIDER.min).toBeLessThan(PRICE_SLIDER.max);
  });

  it('snaps a dragged rating to half stars, and keeps it between 1 and 5', () => {
    expect(snap(3.3, RATING_SLIDER)).toBe(3.5);
    expect(snap(3.2, RATING_SLIDER)).toBe(3);
    expect(snap(0.2, RATING_SLIDER)).toBe(1);
    expect(snap(7, RATING_SLIDER)).toBe(5);
  });

  it('snaps a distance to whole km, between 1 and 50', () => {
    expect(snap(12.4, DISTANCE_SLIDER)).toBe(12);
    expect(snap(0, DISTANCE_SLIDER)).toBe(1);
    expect(snap(80, DISTANCE_SLIDER)).toBe(50);
  });
});

describe('the distance', () => {
  it('sends the chosen distance around the phone', () => {
    expect(path({ radiusKm: 25 }, true)).toBe('/api/providers?lat=36.80000&lng=10.18000&radius=25');
  });

  it('is written with Latin digits in the three languages', () => {
    expect(distanceValue(12, 'fr', fr)).toBe('12 km');
    expect(distanceValue(12, 'en', en)).toBe('12 km');
    expect(distanceValue(12, 'ar', ar)).toBe('12 كم');
  });
});

describe('the rating', () => {
  it('sends minRating, with or without a point', () => {
    expect(path({ minRating: 3.5 })).toBe('/api/providers?minRating=3.5');
    expect(path({ minRating: 4, radiusKm: 5 }, true)).toBe(
      '/api/providers?lat=36.80000&lng=10.18000&radius=5&minRating=4',
    );
  });

  it('reads "4,5 et plus"', () => {
    expect(ratingValue(4.5, 'fr', fr)).toBe('4,5 et plus');
    expect(ratingValue(4.5, 'en', en)).toBe('4.5 and up');
    expect(ratingValue(4.5, 'ar', ar)).toMatch(/^4[.,٫]5 فما فوق$/);
  });
});

describe('the price', () => {
  it('sends the two ends, and no limit at an end of the slider', () => {
    expect(path({ price: { min: 30, max: 120 } })).toBe('/api/providers?priceMin=30&priceMax=120');
    expect(path({ price: { min: PRICE_SLIDER.min, max: 120 } })).toBe(
      '/api/providers?priceMax=120',
    );
    expect(path({ price: { min: 30, max: PRICE_SLIDER.max } })).toBe('/api/providers?priceMin=30');
    expect(path({ price: { min: PRICE_SLIDER.min, max: PRICE_SLIDER.max } })).toBe(
      '/api/providers',
    );
  });

  it('keeps a range of one price (both thumbs on the same value)', () => {
    expect(priceParams({ min: 60, max: 60 })).toEqual({ min: 60, max: 60 });
  });

  it('reads the top of the slider as "and more"', () => {
    expect(priceValue(40, 'fr', fr)).toMatch(/^40\sDT$/);
    expect(priceValue(PRICE_SLIDER.max, 'fr', fr)).toMatch(/^500\sDT et plus$/);
    expect(priceValue(PRICE_SLIDER.max, 'en', en)).toMatch(/and up$/);
  });

  it('names the chip of an active range', () => {
    expect(priceRangeLabel({ min: 30, max: 120 }, 'fr', fr)).toMatch(/^30 – 120\sDT$/);
    expect(priceRangeLabel({ min: 30, max: PRICE_SLIDER.max }, 'fr', fr)).toMatch(
      /^30\sDT et plus$/,
    );
    expect(priceRangeLabel({ min: 0, max: 120 }, 'fr', fr)).toMatch(/^Jusqu'à 120\sDT$/);
    expect(priceRangeLabel({ min: 0, max: 120 }, 'en', en)).toMatch(/^Up to 120/);
    expect(priceRangeLabel({ min: 0, max: 120 }, 'ar', ar)).toMatch(/^حتى 120/);
    expect(priceRangeLabel(null, 'fr', fr)).toBe('Tous les prix');
  });
});

describe('the texts of the filters', () => {
  it('has every sheet and sort text in the three languages, and no English left in French', () => {
    for (const key of Object.keys(fr.sheet) as (keyof typeof fr.sheet)[]) {
      expect(en.sheet[key]).toBeTruthy();
      expect(ar.sheet[key]).toBeTruthy();
    }
    expect(Object.keys(ar.sortLabels)).toEqual(Object.keys(fr.sortLabels));
    const french = [...Object.values(fr.sheet), ...Object.values(fr.sortLabels), fr.sortTitle];
    for (const english of ['Price', 'Rating', 'Sort', 'Reset', 'Apply', 'Nearest', 'Best']) {
      expect(french).not.toContain(english);
    }
  });
});
