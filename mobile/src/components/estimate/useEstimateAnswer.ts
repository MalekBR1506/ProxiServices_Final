import { useCallback } from 'react';

import { api } from '@/lib/api';
import { decisionBody, estimatePath, type EstimateDecision } from '@/lib/estimate';

// The client's answer to the estimated price (PATCH /api/bookings/{id}/estimate). It answers true when
// the server saved it, and calls `onDone` so the screen reads the booking again (a refused estimate
// cancels the booking). A failure answers false: EstimateCard shows an error line.
export function useEstimateAnswer(bookingId: string, onDone: () => void) {
  return useCallback(
    async (decision: EstimateDecision): Promise<boolean> => {
      try {
        await api.patch(estimatePath(bookingId), decisionBody(decision));
        onDone();
        return true;
      } catch {
        return false;
      }
    },
    [bookingId, onDone],
  );
}
