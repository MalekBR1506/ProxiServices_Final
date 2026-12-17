import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import {
  appendBookings,
  bookingsPath,
  hasMoreBookings,
  type BookingsPage,
  type ClientBooking,
} from '@/lib/bookings';

type BookingsState = {
  items: ClientBooking[];
  page: number;
  total: number;
  // 'loading': first load (skeleton). 'ready': rows or empty. 'error': the first load failed.
  status: 'loading' | 'ready' | 'error';
  loadingMore: boolean;
  // The code of the ApiError of the last failed call.
  errorCode: string;
  // What failed last: the first load (error state) or a next page (the rows stay, with a retry).
  failed: 'first' | 'more' | null;
};

const INITIAL: BookingsState = {
  items: [],
  page: 0,
  total: 0,
  status: 'loading',
  loadingMore: false,
  errorCode: '',
  failed: null,
};

const codeOf = (error: unknown): string => (error instanceof ApiError ? error.code : 'UNKNOWN');

// The data of the client bookings screen: the first page, and the next pages (the "Afficher plus"
// button). At most ONE request runs at a time: extra calls are ignored. An answer that arrives after
// the screen closed is dropped.
export function useBookings() {
  const [state, setState] = useState<BookingsState>(INITIAL);
  const generation = useRef(0);
  const busy = useRef(false);
  // The latest state, for the callbacks that must not depend on it.
  const latest = useRef(state);
  useEffect(() => {
    latest.current = state;
  }, [state]);

  const loadFirst = useCallback(() => {
    const mine = ++generation.current;
    busy.current = true;
    setState(INITIAL);
    api
      .get<BookingsPage>(bookingsPath(1))
      .then(
        (body) => {
          if (mine !== generation.current) return;
          setState({ ...INITIAL, items: body.items, page: 1, total: body.total, status: 'ready' });
        },
        (error: unknown) => {
          if (mine !== generation.current) return;
          setState({ ...INITIAL, status: 'error', errorCode: codeOf(error), failed: 'first' });
        },
      )
      .finally(() => {
        if (mine === generation.current) busy.current = false;
      });
  }, []);

  useEffect(() => {
    loadFirst();
    return () => {
      generation.current += 1;
      busy.current = false;
    };
  }, [loadFirst]);

  const loadMore = useCallback(async () => {
    const current = latest.current;
    if (busy.current || current.status !== 'ready') return;
    if (!hasMoreBookings(current.items.length, current.total)) return;

    const mine = generation.current;
    busy.current = true;
    setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
    try {
      const body = await api.get<BookingsPage>(bookingsPath(current.page + 1));
      if (mine !== generation.current) return;
      setState((previous) => ({
        ...previous,
        items: appendBookings(previous.items, body.items),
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
  }, []);

  // "Réessayer": the first load again after an error, or the next page again after a failed one.
  const retry = useCallback(() => {
    if (busy.current) return;
    if (latest.current.failed === 'first') loadFirst();
    else void loadMore();
  }, [loadFirst, loadMore]);

  return { ...state, loadMore, retry };
}
