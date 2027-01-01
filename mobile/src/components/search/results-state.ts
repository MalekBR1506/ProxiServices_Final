import type { ProviderListItem } from './types';

// What the results list of the search screen shows under its header: the rows, the error card, the
// empty state ("Aucun artisan trouvé" and the reset button) or the skeleton. No
// React here, so it is tested in __tests__/search-results-state.test.ts.
export type ResultsState = 'rows' | 'error' | 'empty' | 'loading';
// (The map view is its own component, MapResults: it does not go through this list.)

export function resultsState({
  error,
  items,
  loading,
}: Readonly<{
  error: boolean;
  items: readonly ProviderListItem[] | null;
  loading: boolean;
}>): ResultsState {
  if (items !== null && items.length > 0) return 'rows';
  if (error) return 'error';
  // An answer with no provider, and no new search running.
  if (items !== null && !loading) return 'empty';
  return 'loading';
}
