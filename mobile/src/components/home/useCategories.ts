import { useCallback, useEffect, useState } from 'react';

import { apiGet } from '@/lib/api';

import type { Category } from './trades';

type State = { data: Category[] | null; error: boolean; loading: boolean };

// GET /api/categories. `data` is kept when a retry fails, so the screen never goes blank.
export function useCategories() {
  const [state, setState] = useState<State>({ data: null, error: false, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<{ items: Category[] }>('/api/categories', { signal: controller.signal })
      .then(({ items }) => {
        if (!Array.isArray(items)) throw new TypeError('Unexpected answer');
        setState({ data: items, error: false, loading: false });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ data: previous.data, error: true, loading: false }));
      });
    return () => controller.abort();
  }, [attempt]);

  const refresh = useCallback(() => {
    setState((previous) => ({ ...previous, error: false, loading: true }));
    setAttempt((count) => count + 1);
  }, []);

  return { ...state, refresh };
}
