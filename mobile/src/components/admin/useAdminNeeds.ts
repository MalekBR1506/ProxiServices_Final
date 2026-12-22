import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { NEEDS_PATH, sortGroups, type NeedGroup, type NeedsAnswer } from '@/lib/needs';

type NeedsState = {
  items: NeedGroup[];
  // 'loading': first load (skeleton). 'ready': rows or empty. 'error': first load failed.
  status: 'loading' | 'ready' | 'error';
  refreshing: boolean;
  errorCode: string;
};

const INITIAL: NeedsState = { items: [], status: 'loading', refreshing: false, errorCode: '' };

// The data of the "Besoins non couverts" screen: one request (the API is not paged), pull to refresh,
// retry. An answer that arrives after the screen closed, or after a newer request, is dropped.
export function useAdminNeeds() {
  const [state, setState] = useState<NeedsState>(INITIAL);
  const generation = useRef(0);

  const fetchNeeds = useCallback((mode: 'initial' | 'refresh') => {
    const mine = ++generation.current;
    api.get<NeedsAnswer>(NEEDS_PATH).then(
      (body) => {
        if (mine !== generation.current) return;
        setState({
          items: sortGroups(body.items),
          status: 'ready',
          refreshing: false,
          errorCode: '',
        });
      },
      (error: unknown) => {
        if (mine !== generation.current) return;
        const errorCode = error instanceof ApiError ? error.code : 'UNKNOWN';
        // A failed refresh keeps the rows already shown; the first load shows the error state.
        setState((previous) =>
          mode === 'refresh' && previous.items.length > 0
            ? { ...previous, refreshing: false, errorCode }
            : { ...INITIAL, status: 'error', errorCode },
        );
      },
    );
  }, []);

  useEffect(() => {
    fetchNeeds('initial');
    return () => {
      generation.current += 1;
    };
  }, [fetchNeeds]);

  const refresh = useCallback(() => {
    setState((previous) => ({ ...previous, refreshing: true, errorCode: '' }));
    fetchNeeds('refresh');
  }, [fetchNeeds]);

  const retry = useCallback(() => {
    setState(INITIAL);
    fetchNeeds('initial');
  }, [fetchNeeds]);

  return { ...state, refresh, retry };
}
