import { useCallback, useEffect, useState } from 'react';

import { api } from '@/lib/api';
import type { ProviderReview } from '@/lib/providers';
import { myReviewsPath, MY_REVIEWS_PAGE, withReview } from '@/lib/review-reply';

type Answer = { items: ProviderReview[]; total: number };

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

// The reviews of the logged-in provider (their own profile id), newest first: the first page on
// mount, the next one with `loadMore`. After a failure the reviews already shown stay and `retry` asks
// for the same page again. `replace` puts in the review the server answered after a reply.
export function useMyReviews(profileId: string) {
  const [request, setRequest] = useState<Request>({ page: 1 });
  const [state, setState] = useState<State>(EMPTY);

  useEffect(() => {
    const controller = new AbortController();
    api
      .get<Answer>(myReviewsPath(profileId, request.page), { signal: controller.signal })
      .then((answer) => {
        if (controller.signal.aborted) return;
        setState((previous) => {
          const known = new Set(previous.items.map((review) => review.id));
          return {
            items: [...previous.items, ...answer.items.filter((review) => !known.has(review.id))],
            pages: request.page,
            total: answer.total,
            answered: request,
            failed: false,
          };
        });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setState((previous) => ({ ...previous, answered: request, failed: true }));
      });
    return () => controller.abort();
  }, [profileId, request]);

  const loading = state.answered !== request;
  // A new object each time, so the same page can be asked for again.
  const loadMore = useCallback(() => setRequest({ page: state.pages + 1 }), [state.pages]);
  const retry = useCallback(() => setRequest((previous) => ({ page: previous.page })), []);
  const replace = useCallback(
    (review: ProviderReview) =>
      setState((previous) => ({ ...previous, items: withReview(previous.items, review) })),
    [],
  );

  return {
    reviews: state.items,
    total: state.total,
    loading,
    failed: !loading && state.failed,
    hasMore: state.pages * MY_REVIEWS_PAGE < state.total,
    loadMore,
    retry,
    replace,
  };
}
