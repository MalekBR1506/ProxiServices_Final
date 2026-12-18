import { useCallback, useEffect, useState } from 'react';

import { ApiError } from '@/lib/api';
import { fetchProvider, type PublicProvider } from '@/lib/providers';

// What the public provider screen shows:
//  - loading:  the first load (or a retry) is running
//  - ready:    the provider
//  - notFound: 404, the id does not exist or the provider is not listed
//  - error:    any other failure (network, server), with its code, and `retry`
export type ProviderState =
  | { status: 'loading' }
  | { status: 'ready'; provider: PublicProvider }
  | { status: 'notFound' }
  | { status: 'error'; code: string };

type Settled = { key: string; state: Exclude<ProviderState, { status: 'loading' }> };

export function useProvider(id: string): { state: ProviderState; retry: () => void } {
  const [settled, setSettled] = useState<Settled | null>(null);
  const [attempt, setAttempt] = useState(0);
  // One key per request (the id and the retry counter): an answer that belongs to an older request is
  // never shown, and a new request shows `loading` without setting state inside the effect.
  const key = `${id}:${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    fetchProvider(id, controller.signal).then(
      (provider) => {
        if (!controller.signal.aborted) setSettled({ key, state: { status: 'ready', provider } });
      },
      (error: unknown) => {
        // The screen closed or the id changed: the answer is not wanted any more.
        if (controller.signal.aborted) return;
        setSettled({
          key,
          state:
            error instanceof ApiError && error.status === 404
              ? { status: 'notFound' }
              : { status: 'error', code: error instanceof ApiError ? error.code : 'UNKNOWN' },
        });
      },
    );
    return () => controller.abort();
  }, [id, key]);

  const retry = useCallback(() => setAttempt((value) => value + 1), []);

  const state: ProviderState =
    settled !== null && settled.key === key ? settled.state : { status: 'loading' };
  return { state, retry };
}
