import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  afterStatusChange,
  appendProviders,
  isAdminProvider,
  isAdminProvidersPage,
  providerPath,
  providersPath,
  type AdminProvider,
  type AdminProvidersPage,
  type ProviderAction,
  type ProviderStatus,
} from '@/lib/admin-providers';

type State = {
  items: AdminProvider[];
  page: number;
  total: number;
  // 'loading': first load of a filter (skeleton). 'ready': rows or empty. 'error': first load failed.
  status: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  refreshing: boolean;
  errorCode: string;
  // What failed last: a next page or a refresh (the rows stay, with a retry under them).
  failed: 'more' | 'refresh' | null;
};

const INITIAL: State = {
  items: [],
  page: 0,
  total: 0,
  status: 'loading',
  loadingMore: false,
  refreshing: false,
  errorCode: '',
  failed: null,
};

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'INVALID_RESPONSE');

async function getPage(status: ProviderStatus, page: number): Promise<AdminProvidersPage> {
  const body = await api.get<unknown>(providersPath(status, page));
  if (!isAdminProvidersPage(body)) throw new Error('Unexpected answer of GET /api/admin/providers');
  return body;
}

// The data of the providers screen for one status: the first page, the next pages (scrolling down),
// the pull to refresh, and approve / suspend. At most ONE list request runs at a time. An answer that
// arrives after the filter changed (or the screen closed) is dropped, so a slow answer never shows the
// rows of another filter.
export function useAdminProviders(filter: ProviderStatus) {
  const [state, setState] = useState<State>(INITIAL);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const busy = useRef(false);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  // A new filter starts from nothing: the rows of the old filter must not stay while the new ones load.
  const [shownFilter, setShownFilter] = useState(filter);
  if (shownFilter !== filter) {
    setShownFilter(filter);
    setState(INITIAL);
  }

  useEffect(() => {
    const mine = ++generation.current;
    busy.current = true;
    getPage(filter, 1).then(
      (body) => {
        if (mine !== generation.current) return;
        busy.current = false;
        setState({ ...INITIAL, items: body.items, page: 1, total: body.total, status: 'ready' });
      },
      (error: unknown) => {
        if (mine !== generation.current) return;
        busy.current = false;
        setState({ ...INITIAL, status: 'error', errorCode: codeOf(error) });
      },
    );
    return () => {
      generation.current += 1;
      busy.current = false;
    };
  }, [filter, attempt]);

  // The first page again, quietly: the rows stay until the answer comes. A failure keeps them.
  const refresh = useCallback(async () => {
    if (busy.current || latest.current.status !== 'ready') return;
    const mine = ++generation.current;
    busy.current = true;
    setState((previous) => ({ ...previous, refreshing: true, failed: null, errorCode: '' }));
    try {
      const body = await getPage(filter, 1);
      if (mine !== generation.current) return;
      setState({ ...INITIAL, items: body.items, page: 1, total: body.total, status: 'ready' });
    } catch (error) {
      if (mine !== generation.current) return;
      setState((previous) => ({
        ...previous,
        refreshing: false,
        failed: 'refresh',
        errorCode: codeOf(error),
      }));
    } finally {
      if (mine === generation.current) busy.current = false;
    }
  }, [filter]);

  // The next page. `afterFailure`: the admin pressed "Réessayer" under a failed page.
  const loadMore = useCallback(
    async (afterFailure = false) => {
      const current = latest.current;
      if (busy.current || current.status !== 'ready') return;
      if (current.failed !== null && !afterFailure) return;
      if (current.items.length >= current.total) return;
      const mine = generation.current;
      busy.current = true;
      setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
      try {
        const body = await getPage(filter, current.page + 1);
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          items: appendProviders(previous.items, body.items),
          page: body.page,
          total: body.total,
          loadingMore: false,
        }));
      } catch (error) {
        if (mine !== generation.current) return;
        setState((previous) => ({
          ...previous,
          loadingMore: false,
          failed: 'more',
          errorCode: codeOf(error),
        }));
      } finally {
        if (mine === generation.current) busy.current = false;
      }
    },
    [filter],
  );

  // "Réessayer": the first load again after an error, else the failed refresh or the failed page.
  const retry = useCallback(() => {
    const { status, failed } = latest.current;
    if (status === 'error') {
      setState(INITIAL);
      setAttempt((count) => count + 1);
    } else if (failed === 'refresh') {
      void refresh();
    } else {
      void loadMore(true);
    }
  }, [refresh, loadMore]);

  // Approve or suspend one provider (PATCH). On success the list changes at once: the provider leaves
  // the filter when its new status is another one. A failure is thrown as the ApiError, for the screen.
  const changeStatus = useCallback(
    async (id: string, action: ProviderAction) => {
      const body = await api.patch<{ provider?: unknown }>(providerPath(id), { action });
      const changed = body?.provider;
      if (!isAdminProvider(changed)) {
        void refresh();
        return;
      }
      setState((previous) => {
        const items = afterStatusChange(previous.items, changed, filter);
        return {
          ...previous,
          items,
          total: previous.total - (previous.items.length - items.length),
        };
      });
    },
    [filter, refresh],
  );

  return { ...state, refresh, loadMore, retry, changeStatus };
}
