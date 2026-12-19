import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';
import type { ProviderReview } from '@/lib/providers';

import { hasMoreReviews, mergeReviews, reviewsPath, type ReviewsAnswer } from './reviews';

type Request = Readonly<{ page: number }>;

type State = {
  items: ProviderReview[];
  pages: number;
  total: number;
  // The last request that got an answer, and whether it failed.
  answered: Request | null;
  failed: boolean;
};

const EMPTY: State = { items: [], pages: 0, total: 0, answered: null, failed: false };

// The reviews of one provider: the first page on mount, the next one with `loadMore`. After a failure
// the reviews already shown stay, and `retry` asks for the same page again. The screen remounts the
// list for another provider (its `key`).
export function useReviews(providerId: string) {
  const [request, setRequest] = useState<Request>({ page: 1 });
  const [state, setState] = useState<State>(EMPTY);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<ReviewsAnswer>(reviewsPath(providerId, request.page), { signal: controller.signal })
      .then((answer) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({
          items: mergeReviews(previous.items, answer.items),
          pages: request.page,
          total: answer.total,
          answered: request,
          failed: false,
        }));
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ ...previous, answered: request, failed: true }));
      });
    return () => controller.abort();
  }, [providerId, request]);

  const loading = state.answered !== request;
  // A new object each time, so the same page can be asked for again.
  const loadMore = useCallback(() => setRequest({ page: state.pages + 1 }), [state.pages]);
  const retry = useCallback(() => setRequest((previous) => ({ page: previous.page })), []);

  return {
    reviews: state.items,
    loading,
    failed: !loading && state.failed,
    hasMore: hasMoreReviews(state.pages, state.total),
    loadMore,
    retry,
  };
}
