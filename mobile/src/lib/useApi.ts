import { useCallback, useEffect, useState } from 'react';

import { apiGet } from '@/lib/api';

type State<T> = { data: T | null; error: boolean; loading: boolean };

// GET `path` once, and again when `refresh` is called (the "Réessayer" button). `data` is kept when
// a retry fails, so a screen never goes blank. A request that is cancelled (the screen closed, or a
// new request started) never changes the state.
export function useApiGet<T>(path: string) {
  const [state, setState] = useState<State<T>>({ data: null, error: false, loading: true });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<T>(path, { signal: controller.signal })
      .then((data) => setState({ data, error: false, loading: false }))
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ data: previous.data, error: true, loading: false }));
      });
    return () => controller.abort();
  }, [path, attempt]);

  const refresh = useCallback(() => {
    setState((previous) => ({ ...previous, error: false, loading: true }));
    setAttempt((count) => count + 1);
  }, []);

  return { ...state, refresh };
}
