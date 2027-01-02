import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError } from '@/lib/api';
import { fetchAdminStats, type AdminStats, type StatsPeriod } from '@/lib/admin-stats';

type State =
  { status: 'loading' } | { status: 'error'; code: string } | { status: 'ready'; data: AdminStats };

const codeOf = (error: unknown) => (error instanceof ApiError ? error.code : 'INVALID_RESPONSE');

// The stats of the overview: loaded when the tab opens and again on "Réessayer". `refresh` reloads
// quietly (pull to refresh, and each time the tab gets focus again: a provider may have been approved in
// the other tab): the numbers stay on screen, and a quiet reload that fails keeps them.
// With a `period`, the answer has the numbers of that period (stats.period); changing it loads again.
// Until the new answer is there, `data.period` is still the old period: the screen compares it.
export function useAdminStats(period?: StatsPeriod) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const opened = useRef(false);
  const quiet = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchAdminStats(controller.signal, period).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ status: 'error', code: codeOf(error) });
      },
    );
    return () => controller.abort();
  }, [attempt, period]);

  // The quiet call still running is cancelled when the screen closes.
  useEffect(() => () => quiet.current?.abort(), []);

  const refresh = useCallback(async () => {
    quiet.current?.abort();
    const controller = new AbortController();
    quiet.current = controller;
    setRefreshing(true);
    try {
      const data = await fetchAdminStats(controller.signal, period);
      if (!controller.signal.aborted) setState({ status: 'ready', data });
    } catch (error) {
      if (!controller.signal.aborted) {
        setState((current) =>
          current.status === 'ready' ? current : { status: 'error', code: codeOf(error) },
        );
      }
    } finally {
      if (!controller.signal.aborted) setRefreshing(false);
    }
  }, [period]);

  useFocusEffect(
    useCallback(() => {
      if (opened.current) void refresh();
      opened.current = true;
    }, [refresh]),
  );

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { state, refreshing, retry, refresh };
}
