import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchProviderProfile, profileErrorMessage, type ProviderProfile } from './profile';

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
export function useProviderProfile(options: Readonly<{ refreshOnFocus?: boolean }> = {}) {
  const { refreshOnFocus = false } = options;
  const [state, setState] = useState<State>({ status: 'loading' });
  // Goes up at each retry: the effect runs again for the new value.
  const [attempt, setAttempt] = useState(0);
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
          if (!controller.signal.aborted) setState({ status: 'ready', profile });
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
    setAttempt((current) => current + 1);
  };

  return { state, retry };
}
