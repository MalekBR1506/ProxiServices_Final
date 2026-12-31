import { useCallback, useEffect, useState } from 'react';

import { readPositionOnce } from '@/components/bookings/readPosition';
import { api, ApiError } from '@/lib/api';
import type { BookingStatus } from '@/lib/bookings';
import {
  bookingDetailPath,
  type BookingDetail,
  type BookingDetailResponse,
} from '@/lib/booking-detail';
import {
  answerBody,
  answerPath,
  jobBodyFor,
  type JobAction,
  type RequestAnswer,
} from '@/lib/provider-bookings';

type State =
  | { status: 'loading' }
  | { status: 'error'; errorCode: string }
  | { status: 'ready'; booking: BookingDetail };

const codeOf = (error: unknown): string => (error instanceof ApiError ? error.code : 'UNKNOWN');

// The data of the booking detail screen (GET /api/bookings/{id}) and the moves a provider can make on
// it (PATCH /api/bookings/{id}/status). After a move the booking is read again, so its dates (the
// history) are the ones of the server. An answer that comes after the screen closed is dropped.
export function useBookingDetail(id: string) {
  const [state, setState] = useState<State>({ status: 'loading' });
  // Bumped by retry and after a move: the effect below reads the booking again.
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let closed = false;
    // Started from a callback, not from the body of the effect (react-hooks/set-state-in-effect).
    void Promise.resolve()
      .then(() => api.get<BookingDetailResponse>(bookingDetailPath(id)))
      .then(
        (body) => {
          if (!closed) setState({ status: 'ready', booking: body.booking });
        },
        (error: unknown) => {
          // A refresh that failed keeps the booking that is shown.
          if (!closed) {
            setState((previous) =>
              previous.status === 'ready'
                ? previous
                : { status: 'error', errorCode: codeOf(error) },
            );
          }
        },
      );
    return () => {
      closed = true;
    };
  }, [id, version]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setVersion((value) => value + 1);
  }, []);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  // Accepts or declines. The status changes at once and goes back to `from` if the server refuses (the
  // ApiError is thrown, for the screen to show).
  const answer = useCallback(
    async (choice: RequestAnswer, from: BookingStatus) => {
      const setStatus = (status: BookingStatus) =>
        setState((previous) =>
          previous.status === 'ready'
            ? { status: 'ready', booking: { ...previous.booking, status } }
            : previous,
        );
      setStatus(choice);
      try {
        await api.patch(answerPath(id), answerBody(choice));
        setVersion((value) => value + 1);
      } catch (error) {
        setStatus(from);
        throw error;
      }
    },
    [id],
  );

  // Starts or completes: the status is the one the server answers.
  const advance = useCallback(
    async (action: JobAction) => {
      await api.patch(answerPath(id), await jobBodyFor(action, readPositionOnce));
      setVersion((value) => value + 1);
    },
    [id],
  );

  return { state, retry, reload, answer, advance };
}
