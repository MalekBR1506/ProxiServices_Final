import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';
import { parseSetup, SETUP_PATH, type SetupView } from '@/lib/provider-setup';

type State = { status: 'loading' } | { status: 'error' } | { status: 'ready'; setup: SetupView };

// GET /api/provider/setup: the saved progress of the wizard. `save` sends a PATCH and keeps the
// answer. It throws when the request fails, so the caller can show the error and stay on the step.
export function useProviderSetup(enabled = true) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    api.get<unknown>(SETUP_PATH, { signal: controller.signal }).then(
      (answer) => {
        if (controller.signal.aborted) return;
        const setup = parseSetup(answer);
        setState(setup ? { status: 'ready', setup } : { status: 'error' });
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' });
      },
    );
    return () => controller.abort();
  }, [enabled, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  // Loads again without showing the loading state: the screen on show stays as it is meanwhile.
  const refresh = useCallback(() => setAttempt((count) => count + 1), []);

  const save = useCallback(async (body: object): Promise<SetupView> => {
    const answer = await api.patch<unknown>(SETUP_PATH, body);
    const setup = parseSetup(answer);
    if (!setup) throw new Error('Unexpected answer of the server');
    setState({ status: 'ready', setup });
    return setup;
  }, []);

  return { state, retry, refresh, save };
}
