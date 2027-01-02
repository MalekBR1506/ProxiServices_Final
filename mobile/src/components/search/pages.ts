import type { ProviderListItem } from './types';

// The pure rules of the infinite scroll (the hook and the screen only wire them to React).

// The loaded providers followed by a new page, without the ones already there (a provider can move
// between two pages when the data changes while the user scrolls). The first copy is kept.
export function mergeProviders(
  loaded: readonly ProviderListItem[],
  incoming: readonly ProviderListItem[],
): ProviderListItem[] {
  const seen = new Set(loaded.map((item) => item.id));
  const added = incoming.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
  return [...loaded, ...added];
}

// Is there a next page worth asking for? The API says so with `hasMore`: every filter, the rating
// and the price included (R26), is applied by the server, so its pages are complete.
export function hasMoreResults({
  items,
  hasMore,
}: Readonly<{ items: readonly ProviderListItem[]; hasMore: boolean }>): boolean {
  return hasMore && items.length > 0;
}

// onEndReached fires several times and also when the list is short: a page is only requested when
// the first page is there, no page is loading, and the last one did not fail (a failed page is
// retried by the user, not in a loop).
export function canLoadMore({
  hasMore,
  firstLoaded,
  loadingMore,
  failed,
}: Readonly<{
  hasMore: boolean;
  firstLoaded: boolean;
  loadingMore: boolean;
  failed: boolean;
}>): boolean {
  return hasMore && firstLoaded && !loadingMore && !failed;
}
