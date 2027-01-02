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
  it('follows the API: the server applies every filter, the rating included', () => {
    expect(hasMoreResults({ items: [provider('a')], hasMore: true })).toBe(true);
    expect(hasMoreResults({ items: [provider('a')], hasMore: false })).toBe(false);
    // Providers below a rating are never in the pages, so a low last rating does not stop the list.
    expect(hasMoreResults({ items: [provider('a', 4.9), provider('b', 1)], hasMore: true })).toBe(
      true,
    );
  });

  it('asks for nothing more while the list is empty', () => {
    expect(hasMoreResults({ items: [], hasMore: true })).toBe(false);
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
