import { EMPTY_FILTERS, type SearchFilters } from '@/components/search/filters';
import { canLoadMore, hasMoreResults, mergeProviders } from '@/components/search/pages';
import type { ProviderListItem } from '@/components/search/types';

function provider(id: string, ratingAvg = 4.5): ProviderListItem {
  return {
    id,
    name: id,
    bio: '',
    delegation: 'Tunis',
    latitude: null,
    longitude: null,
    ratingAvg,
    ratingCount: 1,
    categories: [],
    services: [],
  };
}

const ids = (items: readonly ProviderListItem[]) => items.map((item) => item.id);

describe('mergeProviders', () => {
  it('appends the new page after the loaded providers', () => {
    expect(ids(mergeProviders([provider('a'), provider('b')], [provider('c')]))).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('drops the providers that are already there, keeping the first copy', () => {
    const merged = mergeProviders(
      [provider('a', 4.9), provider('b')],
      [provider('b'), provider('a', 1), provider('c')],
    );
    expect(ids(merged)).toEqual(['a', 'b', 'c']);
    expect(merged[0].ratingAvg).toBe(4.9);
  });

  it('drops duplicates inside the new page and handles empty lists', () => {
    expect(ids(mergeProviders([], [provider('a'), provider('a')]))).toEqual(['a']);
    expect(mergeProviders([provider('a')], [])).toHaveLength(1);
  });
});

describe('hasMoreResults', () => {
  const top: SearchFilters = { ...EMPTY_FILTERS, minRating: 4.8 };

  it('follows the API without the rating chip', () => {
    expect(hasMoreResults({ items: [provider('a')], hasMore: true, filters: EMPTY_FILTERS })).toBe(
      true,
    );
    expect(hasMoreResults({ items: [provider('a')], hasMore: false, filters: EMPTY_FILTERS })).toBe(
      false,
    );
  });

  it('keeps going while the rating chip results are all 4.8 or more', () => {
    expect(hasMoreResults({ items: [provider('a', 4.9)], hasMore: true, filters: top })).toBe(true);
  });

  it('stops with the rating chip once a provider is below the minimum (sorted by rating)', () => {
    const items = [provider('a', 4.9), provider('b', 4.7)];
    expect(hasMoreResults({ items, hasMore: true, filters: top })).toBe(false);
  });

  it('does not stop early when another sort is chosen', () => {
    const items = [provider('a', 4.9), provider('b', 4.7)];
    expect(hasMoreResults({ items, hasMore: true, filters: { ...top, sort: 'price' } })).toBe(true);
  });
});

describe('canLoadMore', () => {
  const ready = { hasMore: true, firstLoaded: true, loadingMore: false, failed: false };

  it('allows a page when everything is ready', () => {
    expect(canLoadMore(ready)).toBe(true);
  });

  it.each([
    ['there is no more', { hasMore: false }],
    ['the first page is not there', { firstLoaded: false }],
    ['a page is loading', { loadingMore: true }],
    ['the last page failed', { failed: true }],
  ])('refuses when %s', (_label, change) => {
    expect(canLoadMore({ ...ready, ...change })).toBe(false);
  });
});
