import { useCallback, useEffect, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { evidencePath, readEvidence, type Evidence } from '@/lib/evidence';

type State =
  | { status: 'loading' }
  | { status: 'ready'; evidence: Evidence }
  | { status: 'error'; code: string };

// GET /api/admin/bookings/{id}/evidence (read only), again when `retry` is called. The error keeps the
// code of the API (NOT_FOUND, FORBIDDEN...) so the screen can say what happened.
export function useEvidence(bookingId: string) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<unknown>(evidencePath(bookingId), { signal: controller.signal })
      .then((body) => {
        const evidence = readEvidence(body);
        setState(
          evidence === null
            ? { status: 'error', code: 'INVALID_RESPONSE' }
            : { status: 'ready', evidence },
        );
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setState({ status: 'error', code: error instanceof ApiError ? error.code : 'UNKNOWN' });
      });
    return () => controller.abort();
  }, [bookingId, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  return { state, retry };
}
