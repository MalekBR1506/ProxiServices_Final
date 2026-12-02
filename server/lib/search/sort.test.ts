import { describe, expect, it } from 'vitest';

import {
  defaultSort,
  lowestPriceMin,
  PAGE_SIZE,
  paginate,
  sortProviders,
  type Rankable,
} from './sort';

const provider = (id: string, extra: Partial<Rankable> = {}): Rankable => ({
  id,
  ratingAvg: 0,
  ratingCount: 0,
  lowestPriceMin: null,
  distance: null,
  ...extra,
});

const ids = (items: Rankable[]) => items.map((item) => item.id);

describe('sortProviders', () => {
  it('rating: best average first, then most reviews, then id', () => {
    const items = [
      provider('d', { ratingAvg: 4, ratingCount: 1 }),
      provider('c', { ratingAvg: 5, ratingCount: 1 }),
      provider('b', { ratingAvg: 4, ratingCount: 3 }),
      provider('a', { ratingAvg: 4, ratingCount: 3 }),
    ];
    expect(ids(sortProviders(items, 'rating'))).toEqual(['c', 'a', 'b', 'd']);
  });

  it('price: lowest priceMin first, providers without a price last', () => {
    const items = [
      provider('none'),
      provider('mid', { lowestPriceMin: 40 }),
      provider('low', { lowestPriceMin: 5 }),
      provider('high', { lowestPriceMin: 400 }),
    ];
    expect(ids(sortProviders(items, 'price'))).toEqual(['low', 'mid', 'high', 'none']);
  });

  it('distance: nearest first', () => {
    const items = [
      provider('far', { distance: 9.2 }),
      provider('near', { distance: 0.4 }),
      provider('mid', { distance: 3 }),
    ];
    expect(ids(sortProviders(items, 'distance'))).toEqual(['near', 'mid', 'far']);
  });

  it('breaks ties with the rating', () => {
    const items = [
      provider('low', { lowestPriceMin: 10, ratingAvg: 3 }),
      provider('high', { lowestPriceMin: 10, ratingAvg: 5 }),
    ];
    expect(ids(sortProviders(items, 'price'))).toEqual(['high', 'low']);
  });

  it('does not change the list it receives', () => {
    const items = [provider('b', { ratingAvg: 1 }), provider('a', { ratingAvg: 2 })];
    sortProviders(items, 'rating');
    expect(ids(items)).toEqual(['b', 'a']);
  });
});

describe('defaultSort', () => {
  it('is distance with a point and rating without', () => {
    expect(defaultSort(true)).toBe('distance');
    expect(defaultSort(false)).toBe('rating');
  });
});

describe('lowestPriceMin', () => {
  it('returns the smallest priceMin and ignores missing ones', () => {
    expect(lowestPriceMin([{ priceMin: 40 }, { priceMin: null }, { priceMin: 5 }])).toBe(5);
  });

  it('returns null when no service has a priceMin', () => {
    expect(lowestPriceMin([{ priceMin: null }])).toBeNull();
    expect(lowestPriceMin([])).toBeNull();
  });
});

describe('paginate', () => {
  const items = Array.from({ length: 21 }, (_, index) => index);

  it('uses a fixed page size of 12', () => {
    expect(PAGE_SIZE).toBe(12);
  });

  it('page 1 has 12 items and more pages', () => {
    const result = paginate(items, 1);
    expect(result.items).toHaveLength(12);
    expect(result).toMatchObject({ page: 1, total: 21, hasMore: true });
  });

  it('page 2 has the last 9 items and no more pages', () => {
    const result = paginate(items, 2);
    expect(result.items).toEqual(items.slice(12));
    expect(result).toMatchObject({ page: 2, total: 21, hasMore: false });
  });

  it('a page past the end is empty, not an error', () => {
    const result = paginate(items, 3);
    expect(result.items).toEqual([]);
    expect(result).toMatchObject({ page: 3, total: 21, hasMore: false });
  });

  it('exactly one full page has no next page', () => {
    expect(paginate(items.slice(0, 12), 1).hasMore).toBe(false);
  });
});
