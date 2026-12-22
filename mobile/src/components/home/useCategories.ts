import { useApiGet } from '@/lib/useApi';

import type { Category } from './trades';

// GET /api/categories.
export function useCategories() {
  const { data, error, loading, refresh } = useApiGet<{ items: Category[] }>('/api/categories');
  const items = Array.isArray(data?.items) ? data.items : null;
  // An answer without a list counts as an error.
  return { data: items, error: error || (data !== null && items === null), loading, refresh };
}
