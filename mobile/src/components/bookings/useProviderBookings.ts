import { useCallback, useEffect, useRef, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { appendBookings, bookingsPath, hasMoreBookings } from '@/lib/bookings';
import {
  answerBody,
  answerPath,
  applyStatus,
  changesBeforeAnswer,
  jobBody,
  type ProviderBooking,
  type JobAction,
  type ProviderBookingsPage,
  type RequestAnswer,
} from '@/lib/provider-bookings';

type BookingsState = {
  items: ProviderBooking[];
  // 'loading': first load (skeleton). 'ready': rows or empty. 'error': the first load failed.
  status: 'loading' | 'ready' | 'error';
  // The other pages are still coming (the first rows are already shown).
  loadingMore: boolean;
  // A pull to refresh is running: the rows already shown stay until the new ones are all there.
  refreshing: boolean;
  // The code of the ApiError of the last failed call.
  errorCode: string;
  // What failed last: the first load (error state), a next page (the rows stay, with a retry) or a
  // refresh (the rows stay).
  failed: 'first' | 'more' | 'refresh' | null;
};

const INITIAL: BookingsState = {
  items: [],
  status: 'loading',
  loadingMore: false,
  refreshing: false,
  errorCode: '',
  failed: null,
};

// A server that always answers rows can not keep the phone busy for ever.
const MAX_PAGES = 100;

// The shortest time the pull to refresh spinner is shown.
const MIN_REFRESH_MS = 600;

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const codeOf = (error: unknown): string => (error instanceof ApiError ? error.code : 'UNKNOWN');

// The data of the provider requests screen: the first page, then the other pages one after the other
// until every booking is loaded, so each tab of the filter is complete. One loading runs at a time. An
// answer that arrives after the screen closed (or after a new loading started) is dropped.
export function useProviderBookings() {
  const [state, setState] = useState<BookingsState>(INITIAL);
  const generation = useRef(0);
  const busy = useRef(false);
  // Where a failed loading stops, so "Réessayer" goes on from there: the next page and what is loaded.
  const resume = useRef<{ page: number; items: ProviderBooking[] } | null>(null);

  // Loads from `page` on. `shown` is what is already on the screen (nothing for the first load).
  // `quiet` (a refresh): the screen keeps its rows and changes once, when every page has arrived.
  const load = useCallback(async (page: number, shown: ProviderBooking[], quiet = false) => {
    const mine = ++generation.current;
    busy.current = true;
    resume.current = null;
    let items = shown;
    let next = page;
    try {
      for (let count = 0; count < MAX_PAGES; count += 1) {
        const body = await api.get<ProviderBookingsPage>(bookingsPath(next));
        if (mine !== generation.current) return;
        items = appendBookings(items, body.items);
        const more = body.items.length > 0 && hasMoreBookings(items.length, body.total);
        if (!quiet || !more) {
          // A refresh keeps its spinner: refresh() turns it off, after the minimum time.
          setState((previous) => ({
            items,
            status: 'ready',
            loadingMore: quiet ? false : more,
            refreshing: quiet ? previous.refreshing : false,
            errorCode: '',
            failed: null,
          }));
        }
        if (!more) return;
        next += 1;
      }
    } catch (error) {
      if (mine !== generation.current) return;
      const errorCode = codeOf(error);
      if (quiet) {
        // The rows that were shown stay.
        setState((previous) => ({ ...previous, errorCode, failed: 'refresh' }));
      } else if (next === 1) {
        setState({ ...INITIAL, status: 'error', errorCode, failed: 'first' });
      } else {
        resume.current = { page: next, items };
        setState({
          items,
          status: 'ready',
          loadingMore: false,
          refreshing: false,
          errorCode,
          failed: 'more',
        });
      }
    } finally {
      if (mine === generation.current) busy.current = false;
    }
  }, []);

  useEffect(() => {
    let closed = false;
    // Started from a callback, not from the body of the effect: the first state is already "loading".
    void Promise.resolve().then(() => {
      if (!closed) return load(1, []);
    });
    return () => {
      closed = true;
      generation.current += 1;
      busy.current = false;
    };
  }, [load]);

  // Accepts or declines a request (PATCH). The screen changes at once; if the server refuses, the
  // request comes back as it was and the ApiError is thrown, for the screen to show.
  const answer = useCallback(async (id: string, choice: RequestAnswer, arrivalAt?: string) => {
    const early = changesBeforeAnswer(choice, arrivalAt);
    if (early) {
      setState((previous) => ({ ...previous, items: applyStatus(previous.items, id, choice) }));
    }
    try {
      const body = await api.patch<{
        booking: { id: string; status: ProviderBooking['status']; scheduledAt?: string };
      }>(answerPath(id), answerBody(choice, arrivalAt));
      // An accepted urgent request has the arrival time as its time.
      setState((previous) => ({
        ...previous,
        items: applyStatus(previous.items, id, body.booking.status).map((item) =>
          item.id === id && body.booking.scheduledAt
            ? { ...item, scheduledAt: body.booking.scheduledAt }
            : item,
        ),
      }));
    } catch (error) {
      if (early) {
        setState((previous) => ({
          ...previous,
          items: applyStatus(previous.items, id, 'PENDING'),
        }));
      }
      throw error;
    }
  }, []);

  // Starts or completes a job (PATCH). No guess here: the row takes the status the server answers. A
  // failure is thrown as the ApiError, for the screen to show.
  const advance = useCallback(async (id: string, action: JobAction) => {
    const body = await api.patch<{
      booking: { id: string; status: ProviderBooking['status']; completedAt?: string | null };
    }>(answerPath(id), jobBody(action));
    // The status and the end date the server answers: the counters read them.
    setState((previous) => ({
      ...previous,
      items: previous.items.map((item) =>
        item.id === id
          ? {
              ...item,
              status: body.booking.status,
              completedAt: body.booking.completedAt ?? item.completedAt,
            }
          : item,
      ),
    }));
  }, []);

  // The list again from the first page, without the skeleton and without the pull spinner: after a
  // booking turned out to be different from what the screen showed.
  const reload = useCallback(() => {
    if (busy.current) return;
    void load(1, [], true);
  }, [load]);

  // The pull to refresh: the same, with the spinner.
  const refresh = useCallback(() => {
    if (busy.current) return;
    setState((previous) => ({ ...previous, refreshing: true, errorCode: '', failed: null }));
    // The spinner stays at least a moment: a fast server would answer before it could be seen.
    void Promise.all([load(1, [], true), wait(MIN_REFRESH_MS)]).then(() => {
      setState((previous) => ({ ...previous, refreshing: false }));
    });
  }, [load]);

  // "Réessayer": the first load again after an error, the refresh again after a failed one, or the
  // missing pages after a failed page.
  const failed = state.failed;
  const retry = useCallback(() => {
    if (busy.current) return;
    const stopped = resume.current;
    if (failed === 'refresh') {
      refresh();
    } else if (stopped === null) {
      setState(INITIAL);
      void load(1, []);
    } else {
      setState((previous) => ({ ...previous, loadingMore: true, failed: null, errorCode: '' }));
      void load(stopped.page, stopped.items);
    }
  }, [failed, load, refresh]);

  return { ...state, retry, answer, advance, reload, refresh };
}
