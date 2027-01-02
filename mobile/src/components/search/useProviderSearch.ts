import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '@/lib/api';
import { useApiGet } from '@/lib/useApi';

import { applyMinRating, buildProvidersPath, type Point, type SearchFilters } from './filters';
import { canLoadMore, hasMoreResults, mergeProviders } from './pages';
import type { ProviderListItem } from './types';

// The answer of GET /api/providers (docs/api-contract.md): 12 providers per page. With a point, `place`
// says where it is (its governorate and area, R26).
export type SearchPlace = { governorate: string; area: string };
type ProvidersPage = {
  items: ProviderListItem[];
  page: number;
  total: number;
  hasMore: boolean;
  place?: SearchPlace | null;
};

// The pages after the first, for one search (`path` is the path of its first page: another path
// means another search, and these pages are ignored).
type MorePages = {
  path: string | null;
  items: ProviderListItem[];
  page: number;
  hasMore: boolean;
  loading: boolean;
  failed: boolean;
};

const NO_MORE: MorePages = {
  path: null,
  items: [],
  page: 1,
  hasMore: false,
  loading: false,
  failed: false,
};

// The search request, with infinite scroll. Page 1 is loaded by useApiGet; `loadMore` asks for the
// next page and appends it. A new search (another query, filter or position) is another path: it
// starts again at page 1 and aborts the page request still running, so an old answer can never
// land in the new list. `wait` holds the request back (the position is being read, so the request
// is sent once, with it).
export function useProviderSearch({
  filters,
  query,
  point,
  wait,
}: Readonly<{ filters: SearchFilters; query: string; point: Point | null; wait: boolean }>) {
  const path = wait ? null : buildProvidersPath({ filters, query, point });
  const first = useApiGet<ProvidersPage>(path);
  const { data } = first;

  const [more, setMore] = useState<MorePages>(NO_MORE);
  const running = useRef(false);
  const controller = useRef<AbortController | null>(null);

  // Leaving a search aborts its page request.
  useEffect(() => {
    return () => {
      controller.current?.abort();
      controller.current = null;
      running.current = false;
    };
  }, [path]);

  const firstPage = data !== null && Array.isArray(data.items) ? data : null;
  const current = more.path === path ? more : NO_MORE;
  const loaded = firstPage ? mergeProviders(firstPage.items, current.items) : null;
  const apiHasMore = current.page > 1 ? current.hasMore : (firstPage?.hasMore ?? false);
  const hasMore =
    loaded !== null && hasMoreResults({ items: loaded, hasMore: apiHasMore, filters });

  const loadMore = useCallback(
    (manual = false) => {
      if (path === null || firstPage === null || loaded === null) return;
      if (running.current) return;
      const allowed = canLoadMore({
        hasMore,
        firstLoaded: true,
        loadingMore: false,
        failed: current.failed && !manual,
      });
      if (!allowed) return;

      const page = (current.page > 1 ? current.page : firstPage.page) + 1;
      const next = new AbortController();
      controller.current = next;
      running.current = true;
      setMore({ ...current, path, loading: true, failed: false });

      api
        .get<ProvidersPage>(buildProvidersPath({ filters, query, point, page }), {
          signal: next.signal,
        })
        .then((answer) => {
          if (next.signal.aborted) return;
          if (!Array.isArray(answer.items)) throw new Error('bad answer');
          running.current = false;
          setMore({
            path,
            items: mergeProviders(current.items, answer.items),
            page: answer.page,
            hasMore: answer.hasMore,
            loading: false,
            failed: false,
          });
        })
        .catch(() => {
          if (next.signal.aborted) return;
          running.current = false;
          setMore({ ...current, path, loading: false, failed: true });
        });
    },
    [path, firstPage, loaded, hasMore, current, filters, query, point],
  );

  const refresh = useCallback(() => {
    setMore(NO_MORE);
    first.refresh();
  }, [first]);

  const items = loaded === null ? null : applyMinRating(loaded, filters.minRating);
  return {
    items,
    // The number of results: the total of the API, or, with "Note 4,8+" (a filter of the phone),
    // the ones kept so far.
    total: filters.minRating === null && firstPage ? firstPage.total : (items?.length ?? 0),
    page: current.page > 1 ? current.page : firstPage ? firstPage.page : 1,
    hasMore,
    loadingMore: current.loading,
    loadMoreFailed: current.failed,
    loadMore,
    // An answer without a list counts as an error.
    error: first.error || (data !== null && firstPage === null),
    loading: first.loading,
    // The area of the searched point ("La Marsa"), or null without a point.
    place: firstPage?.place && typeof firstPage.place.area === 'string' ? firstPage.place : null,
    refresh,
  };
}
