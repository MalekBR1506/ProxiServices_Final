import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';

type State<T> = { path: string | null; data: T | null; error: boolean; loading: boolean };

// GET `path` when it changes, and again when `refresh` is called (the "Réessayer" button).
// - `path` null means "not ready yet" (for example waiting for the position): nothing is sent and
//   `loading` stays true.
// - While a new path is loading, `data` is null (the screen shows its skeleton, never the results of
//   the previous path). After a failed retry of the same path, `data` is kept.
// - A request that is cancelled (the screen closed, or a new path) never changes the state.
export function useApiGet<T>(path: string | null) {
  const [state, setState] = useState<State<T>>({ path, data: null, error: false, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (path === null) return;
    const controller = new AbortController();
    api
      .get<T>(path, { signal: controller.signal })
      .then((data) => setState({ path, data, error: false, loading: false }))
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((previous) => ({
          path,
          data: previous.path === path ? previous.data : null,
          error: true,
          loading: false,
        }));
      });
    return () => controller.abort();
  }, [path, attempt]);

  const refresh = useCallback(() => {
    setState((previous) => ({ ...previous, error: false, loading: true }));
    setAttempt((count) => count + 1);
  }, []);

  const stale = state.path !== path;
  return {
    data: stale ? null : state.data,
    error: stale ? false : state.error,
    loading: stale || path === null || state.loading,
    refresh,
  };
}
