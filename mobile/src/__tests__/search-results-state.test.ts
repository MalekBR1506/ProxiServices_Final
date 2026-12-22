import { resultsState } from '@/components/search/results-state';
import type { ProviderListItem } from '@/components/search/types';

const provider = { id: 'p1' } as ProviderListItem;
const base = { map: false, error: false, items: null, loading: false } as const;

describe('resultsState', () => {
  it('shows "Aucun artisan trouvé" in the list view when the answer has no provider', () => {
    expect(resultsState({ ...base, items: [] })).toBe('empty');
  });

  it('shows the rows when the answer has providers', () => {
    expect(resultsState({ ...base, items: [provider] })).toBe('rows');
    // The rows stay while the next search runs: the list does not blink.
    expect(resultsState({ ...base, items: [provider], loading: true })).toBe('rows');
  });

  it('shows the skeleton before the first answer and while a new search runs', () => {
    expect(resultsState(base)).toBe('loading');
    expect(resultsState({ ...base, items: [], loading: true })).toBe('loading');
  });

  it('shows the error card instead of the empty state when the search failed', () => {
    expect(resultsState({ ...base, items: [], error: true })).toBe('error');
    expect(resultsState({ ...base, error: true })).toBe('error');
  });

  it('shows the map placeholder in the map view, whatever the answer', () => {
    expect(resultsState({ ...base, map: true, items: [] })).toBe('placeholder');
    expect(resultsState({ ...base, map: true, items: [provider], error: true })).toBe(
      'placeholder',
    );
  });
});
