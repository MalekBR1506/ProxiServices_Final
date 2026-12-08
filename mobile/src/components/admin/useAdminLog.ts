import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  appendItems,
  hasMore,
  logPath,
  type AdminLogItem,
  type AdminLogPage,
  type LogFilter,
} from '@/lib/admin-log';

type LogState = {
  items: AdminLogItem[];
  page: number;
  total: number;
  // 'loading': first load of a filter (skeleton). 'ready': rows or empty. 'error': first load failed.
  status: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  refreshing: boolean;
  // The code of the ApiError of the last failed call.
  errorCode: string;
  // What failed last: the first load (error state), a next page or a refresh (the rows stay, with a
  // retry under them), or nothing.
  failed: 'first' | 'more' | 'refresh' | null;
};

const INITIAL: LogState = {
  items: [],
  page: 0,
  total: 0,
  status: 'loading',
  loadingMore: false,
  refreshing: false,
  errorCode: '',
  failed: null,
};

// The data of the history screen: the first page of a filter, the next pages (infinite scroll) and the
// pull to refresh. At most ONE request is running: onEndReached can fire many times in a row, and the
// extra calls are ignored. An answer that arrives after the filter changed (or the screen closed) is
// dropped, so a slow answer can never show the rows of another filter.
export function useAdminLog(filter: LogFilter) {
  const [state, setState] = useState<LogState>(INITIAL);
  const generation = useRef(0);
  const busy = useRef(false);
  // The latest state, for the callbacks that must not depend on it (they are called by the list).
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // A new filter starts from nothing: the rows of the old filter must not stay while the new ones load.
  // (State reset during render, the pattern of the React docs, not an effect.)
  const [shownFilter, setShownFilter] = useState(filter);
  if (shownFilter !== filter) {
    setShownFilter(filter);
    setState(INITIAL);
  }

  // Asks for page 1 and replaces the rows. It only changes the state once the answer is there: the
  // callers put the screen in its "loading" or "refreshing" state before calling it.
  const fetchFirst = useCallback(
    (mode: 'initial' | 'refresh') => {
      const mine = ++generation.current;
      busy.current = true;
      api
        .get<AdminLogPage>(logPath(filter, 1))
        .then(
          (body) => {
            if (mine !== generation.current) return;
            setState({
              ...INITIAL,
              items: body.items,
              page: 1,
              total: body.total,
              status: 'ready',
            });
          },
          (error: unknown) => {
            if (mine !== generation.current) return;
            const errorCode = error instanceof ApiError ? error.code : 'UNKNOWN';
            // A failed refresh keeps the rows that were already shown.
            setState((previous) =>
              mode === 'refresh' && previous.items.length > 0
                ? { ...previous, refreshing: false, errorCode, failed: 'refresh' }
                : { ...INITIAL, status: 'error', errorCode, failed: 'first' },
            );
          },
        )
        .finally(() => {
          if (mine === generation.current) busy.current = false;
        });
    },
    [filter],
  );

  // The first page of the filter. Closing the screen, or changing the filter, drops the answer that is
  // still coming.
  useEffect(() => {
    fetchFirst('initial');
    return () => {
      generation.current += 1;
      busy.current = false;
    };
  }, [fetchFirst]);

  // `afterFailure`: the user pressed "Réessayer" under a failed page. Without it a failed page is not
  // asked again by itself, or a dead server would be called in a loop by onEndReached.
  const loadMore = useCallback(
    async (afterFailure = false) => {
      const current = latest.current;
      if (busy.current || current.status !== 'ready') return;
      if (current.failed !== null && !afterFailure) return;
      if (!hasMore(current.items.length, current.total)) return;

      const mine = generation.current;
      busy.current = true;
      setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
      try {
        const body = await api.get<AdminLogPage>(logPath(filter, current.page + 1));
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          items: appendItems(previous.items, body.items),
          page: body.page,
          total: body.total,
          loadingMore: false,
        }));
      } catch (error) {
        if (mine !== generation.current) return;
        const errorCode = error instanceof ApiError ? error.code : 'UNKNOWN';
        setState((previous) => ({ ...previous, loadingMore: false, failed: 'more', errorCode }));
      } finally {
        if (mine === generation.current) busy.current = false;
      }
    },
    [filter],
  );

  const refresh = useCallback(() => {
    if (busy.current) return;
    setState((previous) => ({ ...previous, refreshing: true, errorCode: '', failed: null }));
    fetchFirst('refresh');
  }, [fetchFirst]);

  // "Réessayer": the first load again after an error, or the next page again after a failed one.
  const retry = useCallback(() => {
    if (busy.current) return;
    const { failed } = latest.current;
    if (failed === 'first') {
      setState(INITIAL);
      fetchFirst('initial');
    } else if (failed === 'refresh') {
      setState((previous) => ({ ...previous, refreshing: true, errorCode: '', failed: null }));
      fetchFirst('refresh');
    } else {
      void loadMore(true);
    }
  }, [fetchFirst, loadMore]);

  return { ...state, loadMore, refresh, retry };
}
