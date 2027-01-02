import { liveTexts } from '@/i18n/live';
import { api, ApiError } from '@/lib/api';
import { errorMessage } from '@/lib/error-messages';
import { PAGE_LIMIT } from '@/lib/favourites';
import type { ProviderListItem } from '@/components/search/types';

// The "Mes favoris" screen: the providers of GET /api/favourites (docs/api-contract.md, "Favourites"),
// each one an item of the search. The network call, what the list shows and its texts, without
// React, so they are tested in __tests__/favourites-list.test.ts.

// The keys of the texts in the dictionaries (src/i18n/*.json, group "favourites"). The screen reads them
// with the `t` of useTranslation() (textsWith); the code here and the tests read favouritesListStrings,
// which looks up the current language each time.
export const favouritesListKeys = {
  row: 'favourites.title',
  title: 'favourites.title',
  back: 'buttons.back',
  loading: 'favourites.loading',
  errorTitle: 'favourites.errorTitle',
  emptyTitle: 'favourites.emptyTitle',
  emptyMessage: 'favourites.emptyMessage',
  emptyAction: 'favourites.emptyAction',
  refreshFailed: 'states.listRefreshFailed',
  forbidden: 'favourites.forbidden',
} as const;

export const favouritesListStrings = liveTexts(favouritesListKeys);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

// Is this an item of the search? Only what the row reads is checked strictly: a wrong answer must show an
// error, not crash the screen.
export function isProviderItem(value: unknown): value is ProviderListItem {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.bio === 'string' &&
    typeof value.delegation === 'string' &&
    typeof value.ratingAvg === 'number' &&
    typeof value.ratingCount === 'number' &&
    Array.isArray(value.categories) &&
    Array.isArray(value.services)
  );
}

function invalidResponse(): ApiError {
  return new ApiError({
    status: 200,
    code: 'INVALID_RESPONSE',
    message: 'Unexpected answer of the server',
  });
}

// Every favourite, newest first: the pages of 50 one after the other until all of them are here. (A
// client has a handful of favourites, so one or two requests.) An empty page stops the loop.
export async function fetchFavouriteProviders(signal?: AbortSignal): Promise<ProviderListItem[]> {
  const items: ProviderListItem[] = [];
  const seen = new Set<string>();
  for (let page = 1; ; page += 1) {
    const answer = await api.get<{ items?: unknown; total?: unknown }>(
      `/api/favourites?page=${page}&limit=${PAGE_LIMIT}`,
      { signal },
    );
    if (
      !Array.isArray(answer?.items) ||
      typeof answer.total !== 'number' ||
      !answer.items.every(isProviderItem)
    ) {
      throw invalidResponse();
    }
    for (const item of answer.items) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        items.push(item);
      }
    }
    if (answer.items.length === 0 || page * PAGE_LIMIT >= answer.total) return items;
  }
}

// What the list shows: the loaded providers that are still favourites in the shared store
// (lib/favourites.ts). Taking a heart off, here or on another screen, makes the row go at once; a
// failed removal puts the heart (and the row) back. While the store has not loaded its ids, nothing is
// hidden.
export function visibleFavourites(
  items: readonly ProviderListItem[],
  ids: ReadonlySet<string>,
  storeReady: boolean,
): ProviderListItem[] {
  return storeReady ? items.filter((item) => ids.has(item.id)) : [...items];
}

// Our text for a failed load: the message of the API is English and for developers.
export function favouritesErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return errorMessage(undefined);
  if (error.code === 'FORBIDDEN') return favouritesListStrings.forbidden;
  return errorMessage(error.code);
}

// A pull is only taken when nothing is loading yet and no other reload is running.
export function canRefresh(status: 'loading' | 'error' | 'ready', refreshing: boolean): boolean {
  return status !== 'loading' && !refreshing;
}

// After a failed reload: a list that is on screen stays, with a line that says why; the error card
// shows the new message.
export function afterRefreshFailure(
  status: 'loading' | 'error' | 'ready',
  message: string,
): { status: 'loading' | 'error' | 'ready'; message: string | null; notice: string | null } {
  if (status === 'ready') {
    return {
      status,
      message: null,
      notice: `${favouritesListStrings.refreshFailed} ${message}`,
    };
  }
  if (status === 'error') return { status, message, notice: null };
  return { status, message: null, notice: null };
}
