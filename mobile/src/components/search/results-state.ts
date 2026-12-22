import type { ProviderListItem } from './types';

// What the results list of the search screen shows under its header: the rows, the map placeholder,
// the error card, the empty state ("Aucun artisan trouvé" and the reset button) or the skeleton. No
// React here, so it is tested in __tests__/search-results-state.test.ts.
export type ResultsState = 'rows' | 'placeholder' | 'error' | 'empty' | 'loading';

export function resultsState({
  map,
  error,
  items,
  loading,
}: Readonly<{
  // The map view is on: its placeholder replaces the rows.
  map: boolean;
  error: boolean;
  items: readonly ProviderListItem[] | null;
  loading: boolean;
}>): ResultsState {
  if (map) return 'placeholder';
  if (items !== null && items.length > 0) return 'rows';
  if (error) return 'error';
  // An answer with no provider, and no new search running.
  if (items !== null && !loading) return 'empty';
  return 'loading';
}
