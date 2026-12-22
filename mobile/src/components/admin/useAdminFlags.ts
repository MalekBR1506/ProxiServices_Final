import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  afterReviewed,
  appendFlags,
  flagsPath,
  hasMoreFlags,
  isAlreadyReviewed,
  REVIEW_BODY,
  reviewPath,
  type AdminChatFlag,
  type AdminChatFlagsPage,
  type FlagFilter,
  type FlagStatus,
} from '@/lib/chat-flags';

type FlagsState = {
  items: AdminChatFlag[];
  page: number;
  total: number;
  counts: Record<FlagStatus, number>;
  status: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  refreshing: boolean;
  errorCode: string;
  failed: 'first' | 'more' | 'refresh' | null;
  // The flags whose "Marquer comme vu" is on its way, and the code of the ones that failed.
  reviewing: string[];
  reviewErrors: Record<string, string>;
};

const INITIAL: FlagsState = {
  items: [],
  page: 0,
  total: 0,
  counts: { OPEN: 0, REVIEWED: 0 },
  status: 'loading',
  loadingMore: false,
  refreshing: false,
  errorCode: '',
  failed: null,
  reviewing: [],
  reviewErrors: {},
};

// The data of the "Messages signalés" screen: one filter (À voir / Vus), pages, pull to refresh and
// "Marquer comme vu". At most ONE page request runs at a time, an answer that comes after the filter
// changed is dropped, and a flag is marked once at a time.
export function useAdminFlags(filter: FlagFilter) {
  const [state, setState] = useState<FlagsState>(INITIAL);
  const generation = useRef(0);
  const busy = useRef(false);
  const reviewing = useRef(new Set<string>());
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const [shownFilter, setShownFilter] = useState(filter);
  if (shownFilter !== filter) {
    setShownFilter(filter);
    setState(INITIAL);
  }

  const fetchFirst = useCallback(
    (mode: 'initial' | 'refresh') => {
      const mine = ++generation.current;
      busy.current = true;
      api
        .get<AdminChatFlagsPage>(flagsPath(filter, 1))
        .then(
          (body) => {
            if (mine !== generation.current) return;
            setState({
              ...INITIAL,
              items: body.items,
              page: 1,
              total: body.total,
              counts: body.counts,
              status: 'ready',
            });
          },
          (error: unknown) => {
            if (mine !== generation.current) return;
            const errorCode = error instanceof ApiError ? error.code : 'UNKNOWN';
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

  useEffect(() => {
    fetchFirst('initial');
    return () => {
      generation.current += 1;
      busy.current = false;
    };
  }, [fetchFirst]);

  const loadMore = useCallback(
    async (afterFailure = false) => {
      const current = latest.current;
      if (busy.current || current.status !== 'ready') return;
      if (current.failed !== null && !afterFailure) return;
      if (!hasMoreFlags(current.items.length, current.total)) return;

      const mine = generation.current;
      busy.current = true;
      setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
      try {
        const body = await api.get<AdminChatFlagsPage>(flagsPath(filter, current.page + 1));
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          items: appendFlags(previous.items, body.items),
          page: body.page,
          total: body.total,
          counts: body.counts,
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

  // "Marquer comme vu". Another admin who was faster (409) counts as done.
  const markReviewed = useCallback(
    (id: string) => {
      if (reviewing.current.has(id)) return;
      reviewing.current.add(id);
      const mine = generation.current;
      setState((previous) => {
        const reviewErrors = { ...previous.reviewErrors };
        delete reviewErrors[id];
        return { ...previous, reviewing: [...previous.reviewing, id], reviewErrors };
      });
      const done = () => {
        reviewing.current.delete(id);
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          ...afterReviewed(previous, id, filter),
          reviewing: previous.reviewing.filter((entry) => entry !== id),
        }));
      };
      api.patch(reviewPath(id), REVIEW_BODY).then(done, (error: unknown) => {
        const code = error instanceof ApiError ? error.code : 'UNKNOWN';
        if (isAlreadyReviewed(code)) {
          done();
          return;
        }
        reviewing.current.delete(id);
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          reviewing: previous.reviewing.filter((entry) => entry !== id),
          reviewErrors: { ...previous.reviewErrors, [id]: code },
        }));
      });
    },
    [filter],
  );

  return { ...state, loadMore, refresh, retry, markReviewed };
}
