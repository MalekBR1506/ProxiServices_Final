import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  appendItems,
  hasMore,
  isUnread,
  markAllReadLocally,
  markReadLocally,
  notificationsPath,
  READ_ALL_PATH,
  readPath,
  restoreReadAt,
  restoreUnread,
  type AppNotification,
  type NotificationsPage,
} from '@/lib/notifications';

import { useUnread } from './NotificationsProvider';

type ListState = {
  items: AppNotification[];
  page: number;
  total: number;
  // 'loading': first load (skeleton). 'ready': rows or empty. 'error': first load failed.
  status: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  refreshing: boolean;
  errorCode: string;
  // What failed last: the first load, a next page or a refresh (rows stay, with a retry under them).
  failed: 'first' | 'more' | 'refresh' | null;
};

const INITIAL: ListState = {
  items: [],
  page: 0,
  total: 0,
  status: 'loading',
  loadingMore: false,
  refreshing: false,
  errorCode: '',
  failed: null,
};

// The data of the notifications screen: first page, next pages (infinite scroll), pull to refresh and
// "mark as read". At most ONE list request runs at a time (onEndReached can fire many times).
// `markRead` changes the row and the tab badge at once, then tells the server; if the server refuses,
// both go back and it answers false so the screen can say so.
export function useNotifications() {
  const { arrivals, unreadCount, setUnreadCount, adjustUnread } = useUnread();
  const [markingAll, setMarkingAll] = useState(false);
  const [state, setState] = useState<ListState>(INITIAL);
  const generation = useRef(0);
  const busy = useRef(false);
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const fetchFirst = useCallback(
    (mode: 'initial' | 'refresh') => {
      const mine = ++generation.current;
      busy.current = true;
      api
        .get<NotificationsPage>(notificationsPath(1))
        .then(
          (body) => {
            if (mine !== generation.current) return;
            setUnreadCount(body.unreadCount);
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
    [setUnreadCount],
  );

  useEffect(() => {
    Promise.resolve().then(() => fetchFirst('initial'));
    return () => {
      generation.current += 1;
      busy.current = false;
    };
  }, [fetchFirst]);

  // New notifications arrived while the app is open: show them, without a spinner. When a request is
  // already running it is left alone (a first load brings them anyway, a pull to refresh too).
  useEffect(() => {
    if (arrivals === 0 || busy.current) return;
    Promise.resolve().then(() => fetchFirst('refresh'));
  }, [arrivals, fetchFirst]);

  const loadMore = useCallback(async (afterFailure = false) => {
    const current = latest.current;
    if (busy.current || current.status !== 'ready') return;
    if (current.failed !== null && !afterFailure) return;
    if (!hasMore(current.items.length, current.total)) return;

    const mine = generation.current;
    busy.current = true;
    setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
    try {
      const body = await api.get<NotificationsPage>(notificationsPath(current.page + 1));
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
  }, []);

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

  // Marks one notification as read. Already read: nothing to do (true).
  const markRead = useCallback(
    async (id: string): Promise<boolean> => {
      const item = latest.current.items.find((entry) => entry.id === id);
      if (!item || !isUnread(item)) return true;

      setState((previous) => ({
        ...previous,
        items: markReadLocally(previous.items, id, new Date().toISOString()),
      }));
      adjustUnread(-1);
      try {
        await api.patch(readPath(id));
        return true;
      } catch {
        setState((previous) => ({
          ...previous,
          items: restoreReadAt(previous.items, id, null),
        }));
        adjustUnread(1);
        return false;
      }
    },
    [adjustUnread],
  );

  // Marks everything as read, also the notifications of the pages not loaded yet. The rows and the
  // badge change at once; false when the server refused, and then they go back.
  const markAllRead = useCallback(async (): Promise<boolean> => {
    const ids = new Set(latest.current.items.filter(isUnread).map((entry) => entry.id));
    const before = unreadCount;

    setMarkingAll(true);
    setState((previous) => ({
      ...previous,
      items: markAllReadLocally(previous.items, new Date().toISOString()),
    }));
    setUnreadCount(0);
    try {
      await api.post(READ_ALL_PATH);
      return true;
    } catch {
      setState((previous) => ({ ...previous, items: restoreUnread(previous.items, ids) }));
      setUnreadCount(before);
      return false;
    } finally {
      setMarkingAll(false);
    }
  }, [unreadCount, setUnreadCount]);

  return {
    ...state,
    unreadCount,
    markingAll,
    loadMore,
    refresh,
    retry,
    markRead,
    markAllRead,
  };
}
