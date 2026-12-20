import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { agendaErrorMessage, fetchAgenda, type Agenda } from './agenda';
import { afterBackgroundFailure, afterRefreshFailure, canRefresh } from './refresh';

type Loaded = { month: string } & (
  { status: 'error'; message: string } | { status: 'ready'; data: Agenda }
);
export type AgendaState =
  { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: Agenda };

// Loads the agenda of `month` when the screen opens and each time the month changes (the old month stays
// out of sight: the new one shows the loading state), and again on `retry`. `refresh` reloads quietly:
// the month stays on screen and `notice` says why if it failed. The month is also reloaded quietly each
// time the tab gets focus again (a booking may have arrived): not at the first focus, and the screen never
// goes back to the loading state.
export function useAgenda(month: string, failedText: string) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusCount, setFocusCount] = useState(0);
  const opened = useRef(false);

  const state: AgendaState =
    loaded === null || loaded.month !== month ? { status: 'loading' } : loaded;

  useEffect(() => {
    const controller = new AbortController();
    fetchAgenda(month, controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        setNotice(null);
        setLoaded({ month, status: 'ready', data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const message = agendaErrorMessage(error);
        setLoaded((current) =>
          current !== null && current.month === month
            ? { month, ...afterBackgroundFailure(current, message) }
            : { month, status: 'error', message },
        );
      },
    );
    return () => controller.abort();
  }, [month, attempt, focusCount]);

  useFocusEffect(
    useCallback(() => {
      if (!opened.current) {
        opened.current = true;
        return;
      }
      setFocusCount((current) => current + 1);
    }, []),
  );

  const retry = () => {
    setLoaded(null);
    setNotice(null);
    setAttempt((current) => current + 1);
  };

  const refresh = async (): Promise<boolean> => {
    if (!canRefresh(state.status, refreshing)) return false;
    setRefreshing(true);
    setNotice(null);
    try {
      setLoaded({ month, status: 'ready', data: await fetchAgenda(month) });
      return true;
    } catch (error) {
      const outcome = afterRefreshFailure(state, agendaErrorMessage(error));
      setLoaded(outcome.state.status === 'loading' ? null : { month, ...outcome.state });
      setNotice(outcome.notice === null ? null : `${failedText} ${outcome.notice}`);
      return false;
    } finally {
      setRefreshing(false);
    }
  };

  return { state, retry, refresh, refreshing, notice };
}

export type AgendaHook = ReturnType<typeof useAgenda>;
