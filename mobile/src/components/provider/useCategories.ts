import { useEffect, useState } from 'react';

import { errorMessage } from '@/lib/error-messages';

import { fetchCategories } from './profile-edit';
import type { ProfileCategory } from './profile';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; categories: readonly ProfileCategory[] };

// The categories to choose from (GET /api/categories), loaded when the form opens, and again on `retry`.
export function useCategories() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCategories(controller.signal).then(
      (categories) => {
        if (!controller.signal.aborted) setState({ status: 'ready', categories });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        const code = (error as { code?: string } | null)?.code;
        setState({ status: 'error', message: errorMessage(code) });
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
