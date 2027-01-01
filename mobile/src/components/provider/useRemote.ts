import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { afterBackgroundFailure, afterRefreshFailure, canRefresh } from './refresh';

type State<T> =
  { status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: T };

// Loads one thing from the API when the screen opens, and again on `retry`. `refresh` reloads quietly
// (the data stays on screen; if it fails `notice` says why). `set` puts new data in place after a save,
// an add or a delete, without asking the server again. `fetcher` and `toMessage` must be functions that
// do not change between renders (defined at the top level of a file). With `reloadOnFocus`, the data is
// also reloaded quietly each time the screen gets focus again (a tab that stays mounted): not at the first
// focus, which is the first load, and the screen never goes back to the loading state.
export function useRemote<T>(
  fetcher: (signal?: AbortSignal) => Promise<T>,
  toMessage: (error: unknown) => string,
  reloadOnFocus = false,
) {
  const [state, setState] = useState<State<T>>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [focusCount, setFocusCount] = useState(0);
  const opened = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetcher(controller.signal).then(
      (data) => {
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState((current) => afterBackgroundFailure(current, toMessage(error)));
        }
      },
    );
    return () => controller.abort();
  }, [attempt, focusCount, fetcher, toMessage]);

  useFocusEffect(
    useCallback(() => {
      if (!reloadOnFocus) return;
      if (!opened.current) {
        opened.current = true;
        return;
      }
      setFocusCount((current) => current + 1);
    }, [reloadOnFocus]),
  );

  const retry = () => {
    setState({ status: 'loading' });
    setNotice(null);
    setAttempt((current) => current + 1);
  };

  // Returns true when the reload worked.
  const refresh = async (failedText: string): Promise<boolean> => {
    if (!canRefresh(state.status, refreshing)) return false;
    setRefreshing(true);
    setNotice(null);
    try {
      setState({ status: 'ready', data: await fetcher() });
      return true;
    } catch (error) {
      const outcome = afterRefreshFailure(state, toMessage(error));
      setState(outcome.state);
      setNotice(outcome.notice === null ? null : `${failedText} ${outcome.notice}`);
      return false;
    } finally {
      setRefreshing(false);
    }
  };

  const set = (data: T) => setState({ status: 'ready', data });

  return { state, retry, refresh, refreshing, notice, set };
}

export type RemoteHook<T> = ReturnType<typeof useRemote<T>>;
