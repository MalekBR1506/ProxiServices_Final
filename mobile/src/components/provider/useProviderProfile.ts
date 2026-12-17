import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchProviderProfile, profileErrorMessage, type ProviderProfile } from './profile';
import { afterRefreshFailure, canRefresh, refreshNotice, refreshStrings } from './refresh';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: ProviderProfile };

// Loads the profile of the logged-in provider when the screen opens, and again on `retry`. An answer
// that arrives after the screen closed (or after a retry) is dropped.
//
// With `refreshOnFocus` the profile is also loaded again, quietly, each time the screen comes back in
// front (for example after the edit form): the card on screen stays while it loads, and stays as it is
// if this reload fails.
//
// `refresh` is the pull to refresh: quiet too. If it fails, the card stays and `notice` says why (shown
// above the card); on the error screen the error message is updated.
export function useProviderProfile(options: Readonly<{ refreshOnFocus?: boolean }> = {}) {
  const { refreshOnFocus = false } = options;
  const [state, setState] = useState<State>({ status: 'loading' });
  // Goes up at each retry: the effect runs again for the new value.
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // The first focus is the opening of the screen: the effect above already loads the profile then.
  const opened = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchProviderProfile(controller.signal).then(
      (profile) => {
        if (!controller.signal.aborted) setState({ status: 'ready', profile });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: profileErrorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [attempt]);

  useFocusEffect(
    useCallback(() => {
      if (!refreshOnFocus) return undefined;
      if (!opened.current) {
        opened.current = true;
        return undefined;
      }
      const controller = new AbortController();
      fetchProviderProfile(controller.signal).then(
        (profile) => {
          if (!controller.signal.aborted) {
            setState({ status: 'ready', profile });
            setNotice(null);
          }
        },
        () => {
          // Keep what is on screen.
        },
      );
      return () => controller.abort();
    }, [refreshOnFocus]),
  );

  const retry = () => {
    setState({ status: 'loading' });
    setNotice(null);
    setAttempt((current) => current + 1);
  };

  const refresh = async () => {
    if (!canRefresh(state.status, refreshing)) return;
    setRefreshing(true);
    setNotice(null);
    try {
      const profile = await fetchProviderProfile();
      setState({ status: 'ready', profile });
    } catch (error) {
      const outcome = afterRefreshFailure(state, profileErrorMessage(error));
      setState(outcome.state);
      setNotice(
        outcome.notice === null
          ? null
          : refreshNotice(refreshStrings.profileFailed, outcome.notice),
      );
    } finally {
      setRefreshing(false);
    }
  };

  return { state, retry, refresh, refreshing, notice };
}

export type ProviderProfileHook = ReturnType<typeof useProviderProfile>;
