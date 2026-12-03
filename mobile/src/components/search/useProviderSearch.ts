import { useApiGet } from '@/lib/useApi';

import { applyMinRating, buildProvidersPath, type Point, type SearchFilters } from './filters';
import type { ProviderListItem } from './types';

// The answer of GET /api/providers (docs/api-contract.md): 12 providers per page.
type ProvidersPage = { items: ProviderListItem[]; page: number; total: number; hasMore: boolean };

// The search request. Only page 1 is loaded for now; `page` and `hasMore` are kept so that loading
// the next pages can be added without changing the screen. `wait` holds the request back (the
// position is being read, so the request is sent once, with it).
export function useProviderSearch({
  filters,
  query,
  point,
  wait,
}: Readonly<{ filters: SearchFilters; query: string; point: Point | null; wait: boolean }>) {
  const path = wait ? null : buildProvidersPath({ filters, query, point });
  const { data, error, loading, refresh } = useApiGet<ProvidersPage>(path);

  const valid = data !== null && Array.isArray(data.items);
  const items = valid ? applyMinRating(data.items, filters.minRating) : null;
  return {
    items,
    total: valid ? data.total : 0,
    page: valid ? data.page : 1,
    hasMore: valid ? data.hasMore : false,
    // An answer without a list counts as an error.
    error: error || (data !== null && !valid),
    loading,
    refresh,
  };
}
