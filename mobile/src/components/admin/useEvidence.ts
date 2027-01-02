import { useCallback, useEffect, useState } from 'react';

import { api, ApiError } from '@/lib/api';
import { evidencePath, readEvidence, type Evidence } from '@/lib/evidence';

type State =
  | { status: 'loading' }
  | { status: 'ready'; evidence: Evidence }
  | { status: 'error'; code: string };

// GET /api/admin/bookings/{id}/evidence?reportId= (read only), again when `retry` is called. The error
// keeps the code of the API (NOT_FOUND, FORBIDDEN...) so the screen can say what happened. Without a
// report id nothing is asked: the route would refuse it (400), and the state is MISSING_REPORT.
export function useEvidence(bookingId: string, reportId: string | null) {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (reportId === null) return;
    const controller = new AbortController();
    api
      .get<unknown>(evidencePath(bookingId, reportId), { signal: controller.signal })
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
  }, [bookingId, reportId, attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((count) => count + 1);
  }, []);

  // Without a report nothing was asked: the screen shows why.
  const shown: State = reportId === null ? { status: 'error', code: 'MISSING_REPORT' } : state;
  return { state: shown, retry };
}
