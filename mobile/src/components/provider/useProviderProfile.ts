import { useEffect, useState } from 'react';

import { fetchProviderProfile, profileErrorMessage, type ProviderProfile } from './profile';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; profile: ProviderProfile };

// Loads the profile of the logged-in provider when the screen opens, and again on `retry`. An answer
// that arrives after the screen closed (or after a retry) is dropped.
export function useProviderProfile() {
  const [state, setState] = useState<State>({ status: 'loading' });
  // Goes up at each retry: the effect runs again for the new value.
  const [attempt, setAttempt] = useState(0);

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

  const retry = () => {
    setState({ status: 'loading' });
    setAttempt((current) => current + 1);
  };

  return { state, retry };
}
