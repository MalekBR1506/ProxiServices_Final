import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { afterRefreshFailure, canRefresh } from './refresh';
import { fetchTradeRequests, loadErrorMessage, type TradeRequest } from './trade-requests';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: TradeRequest[] };

// The trade requests of the provider (GET /api/provider/trade-requests): loaded when the screen opens,
// again on `retry`, and again quietly each time the screen gets focus (the request is sent from the edit
// screen, which covers this one): not at the first focus, and the list stays on screen while it loads.
// `refresh` is the pull to refresh: if it fails, `notice` says why and the list stays.
export function useTradeRequests(failedText: string) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [focusCount, setFocusCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const opened = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchTradeRequests(controller.signal).then(
      (data) => {
        if (controller.signal.aborted) return;
        setNotice(null);
        setState({ status: 'ready', data });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const message = loadErrorMessage(error);
        // What is already on screen stays when a reload by itself fails.
        setState((current) =>
          current.status === 'ready' ? current : { status: 'error', message },
        );
      },
    );
    return () => controller.abort();
  }, [attempt, focusCount]);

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
    setState({ status: 'loading' });
    setNotice(null);
    setAttempt((current) => current + 1);
  };

  const refresh = async (): Promise<boolean> => {
    if (!canRefresh(state.status, refreshing)) return false;
    setRefreshing(true);
    setNotice(null);
    try {
      setState({ status: 'ready', data: await fetchTradeRequests() });
      return true;
    } catch (error) {
      const outcome = afterRefreshFailure(state, loadErrorMessage(error));
      setState(outcome.state);
      setNotice(outcome.notice === null ? null : `${failedText} ${outcome.notice}`);
      return false;
    } finally {
      setRefreshing(false);
    }
  };

  return { state, retry, refresh, refreshing, notice };
}

export type TradeRequestsHook = ReturnType<typeof useTradeRequests>;
