import {
  afterRefreshFailure,
  canRefresh,
  favouritesErrorMessage,
  favouritesListStrings,
  fetchFavouriteProviders,
  isProviderItem,
  visibleFavourites,
} from '@/components/favourites/list';
import type { ProviderListItem } from '@/components/search/types';
import { ApiError, configureApi } from '@/lib/api';
import { createFavouritesStore, type FavouritesApi } from '@/lib/favourites';

// The logic of "Mes favoris": what the list loads, what it shows, removal, the empty state and the
// failed reload. No React: the screen is tested through what it calls.

const API = 'http://192.168.1.20:3000';
const fetchMock = jest.fn();

function provider(id: string): ProviderListItem {
  return {
    id,
    name: `Provider ${id}`,
    bio: 'Plombier.',
    delegation: 'Ben Arous',
    latitude: 36.75,
    longitude: 10.22,
    ratingAvg: 4.5,
    ratingCount: 2,
    categories: [],
    services: [],
  };
}

function answer(status: number, body?: unknown) {
  fetchMock.mockResolvedValue({
    status,
    ok: status >= 200 && status < 300,
    text: async () => (body === undefined ? '' : JSON.stringify(body)),
  });
}

beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
  process.env.EXPO_PUBLIC_API_URL = API;
  configureApi({ getToken: () => 'token', onUnauthorized: jest.fn() });
});

afterAll(() => {
  delete process.env.EXPO_PUBLIC_API_URL;
  configureApi(null);
});

describe('fetchFavouriteProviders', () => {
  it('GETs the first page of 50 and returns the providers in the order of the API', async () => {
    answer(200, { items: [provider('b'), provider('a')], page: 1, limit: 50, total: 2 });

    const items = await fetchFavouriteProviders();

    expect(items.map((item) => item.id)).toEqual(['b', 'a']);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/favourites?page=1&limit=50`);
    expect(init.method).toBe('GET');
  });

  it('loads every page when there are more than 50', async () => {
    const first = Array.from({ length: 50 }, (_, i) => provider(`p${i}`));
    fetchMock
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        text: async () => JSON.stringify({ items: first, page: 1, limit: 50, total: 52 }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        text: async () =>
          JSON.stringify({ items: [provider('x'), provider('y')], page: 2, limit: 50, total: 52 }),
      });

    const items = await fetchFavouriteProviders();

    expect(items).toHaveLength(52);
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${API}/api/favourites?page=1&limit=50`,
      `${API}/api/favourites?page=2&limit=50`,
    ]);
  });

  it('stops on an empty page and never shows a provider twice', async () => {
    fetchMock
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        text: async () => JSON.stringify({ items: [provider('a'), provider('a')], total: 500 }),
      })
      .mockResolvedValueOnce({
        status: 200,
        ok: true,
        text: async () => JSON.stringify({ items: [], total: 500 }),
      });

    const items = await fetchFavouriteProviders();

    expect(items.map((item) => item.id)).toEqual(['a']);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('gives an empty list for a client without favourites', async () => {
    answer(200, { items: [], page: 1, limit: 50, total: 0 });

    await expect(fetchFavouriteProviders()).resolves.toEqual([]);
  });

  it('refuses a wrong answer', async () => {
    answer(200, { items: [{ id: 1 }], total: 1 });
    await expect(fetchFavouriteProviders()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });

    answer(200, { nope: true });
    await expect(fetchFavouriteProviders()).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('throws the error of the API', async () => {
    answer(403, { error: { code: 'FORBIDDEN', message: "You don't have access to this." } });

    await expect(fetchFavouriteProviders()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('checks the provider item', () => {
    expect(isProviderItem(provider('a'))).toBe(true);
    expect(isProviderItem({ ...provider('a'), services: undefined })).toBe(false);
    expect(isProviderItem(null)).toBe(false);
  });
});

describe('what the list shows', () => {
  const items = [provider('a'), provider('b'), provider('c')];

  it('shows the providers that are still favourites, in the same order', () => {
    expect(visibleFavourites(items, new Set(['c', 'a']), true).map((item) => item.id)).toEqual([
      'a',
      'c',
    ]);
  });

  it('shows an empty list (the empty state) when no heart is left', () => {
    expect(visibleFavourites(items, new Set(), true)).toEqual([]);
    expect(visibleFavourites([], new Set(['a']), true)).toEqual([]);
  });

  it('hides nothing while the store has not loaded its ids', () => {
    expect(visibleFavourites(items, new Set(), false)).toHaveLength(3);
  });

  it('does not show a favourite that is in the store but not loaded yet (it comes with the reload)', () => {
    expect(visibleFavourites(items, new Set(['a', 'new']), true).map((i) => i.id)).toEqual(['a']);
  });
});

describe('removal with the shared store', () => {
  function makeStore(over: Partial<FavouritesApi> = {}) {
    const api: FavouritesApi = {
      fetchPage: jest.fn().mockResolvedValue({ ids: ['a', 'b'], total: 2 }),
      save: jest.fn().mockResolvedValue(undefined),
      remove: jest.fn().mockResolvedValue(undefined),
      ...over,
    };
    return createFavouritesStore(api);
  }
  const loaded = [provider('a'), provider('b')];
  const shown = (store: ReturnType<typeof makeStore>) => {
    const { ids, status } = store.getSnapshot();
    return visibleFavourites(loaded, ids, status === 'ready').map((item) => item.id);
  };

  it('makes the row go at once when the heart is taken off', async () => {
    let finish!: () => void;
    const store = makeStore({ remove: jest.fn(() => new Promise<void>((ok) => (finish = ok))) });
    await store.load();
    expect(shown(store)).toEqual(['a', 'b']);

    const tap = store.toggle('a');
    expect(shown(store)).toEqual(['b']);

    finish();
    await tap;
    expect(shown(store)).toEqual(['b']);
  });

  it('brings the row back when the removal fails', async () => {
    const store = makeStore({
      remove: jest
        .fn()
        .mockRejectedValue(new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'x' })),
    });
    await store.load();

    await store.toggle('a');

    expect(shown(store)).toEqual(['a', 'b']);
  });

  it('leaves the empty state after the last heart is taken off', async () => {
    const store = makeStore({ fetchPage: jest.fn().mockResolvedValue({ ids: ['a'], total: 1 }) });
    await store.load();

    await store.toggle('a');

    expect(visibleFavourites([provider('a')], store.getSnapshot().ids, true)).toEqual([]);
  });
});

describe('the reload', () => {
  it('takes a pull unless the first load or another reload is running', () => {
    expect(canRefresh('ready', false)).toBe(true);
    expect(canRefresh('error', false)).toBe(true);
    expect(canRefresh('loading', false)).toBe(false);
    expect(canRefresh('ready', true)).toBe(false);
  });

  it('keeps the list and says why when a pull fails', () => {
    const outcome = afterRefreshFailure('ready', 'Pas de connexion internet');
    expect(outcome.status).toBe('ready');
    expect(outcome.notice).toBe(`${favouritesListStrings.refreshFailed} Pas de connexion internet`);
    expect(outcome.message).toBeNull();
  });

  it('updates the message of the error card, with no notice', () => {
    expect(afterRefreshFailure('error', 'new')).toEqual({
      status: 'error',
      message: 'new',
      notice: null,
    });
  });

  it('has a French text for a failed load, never the English one of the API', () => {
    const error = new ApiError({ status: 500, code: 'SERVER_ERROR', message: 'English message' });
    expect(favouritesErrorMessage(error)).not.toContain('English');
    expect(favouritesErrorMessage(new Error('boom'))).toEqual(expect.any(String));
    expect(
      favouritesErrorMessage(new ApiError({ status: 403, code: 'FORBIDDEN', message: 'x' })),
    ).toBe(favouritesListStrings.forbidden);
  });
});

describe('the texts', () => {
  it('has the empty state asked for', () => {
    expect(favouritesListStrings.emptyTitle).toBe('Aucun favori pour le moment');
    expect(favouritesListStrings.emptyMessage.length).toBeGreaterThan(0);
    expect(favouritesListStrings.emptyAction).toBe('Chercher un artisan');
    expect(favouritesListStrings.row).toBe('Mes favoris');
  });
});
