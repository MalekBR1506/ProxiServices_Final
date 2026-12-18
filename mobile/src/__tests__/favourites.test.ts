import {
  canFavourite,
  createFavouritesStore,
  favouriteErrorMessage,
  favouritesApi,
  favouriteStrings,
  PAGE_LIMIT,
  type FavouritesApi,
} from '@/lib/favourites';
import { ApiError, configureApi } from '@/lib/api';

// The favourites of a client: who sees the heart, the store (load every page, optimistic tap, rollback,
// logout) and the requests. No React: the store takes its network calls as arguments.

// A promise that is resolved or rejected by hand, to look at the state in the middle of a request.
function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((ok, no) => {
    resolve = ok;
    reject = no;
  });
  return { promise, resolve, reject };
}

function makeApi(over: Partial<FavouritesApi> = {}): jest.Mocked<FavouritesApi> {
  return {
    fetchPage: jest.fn().mockResolvedValue({ ids: [], total: 0 }),
    save: jest.fn().mockResolvedValue(undefined),
    remove: jest.fn().mockResolvedValue(undefined),
    ...over,
  } as jest.Mocked<FavouritesApi>;
}

const networkError = () => new ApiError({ status: 0, code: 'NETWORK_ERROR', message: 'offline' });

describe('who sees the heart', () => {
  it('is only a logged-in client', () => {
    expect(canFavourite({ role: 'CLIENT' })).toBe(true);
    expect(canFavourite({ role: 'PROVIDER' })).toBe(false);
    expect(canFavourite({ role: 'ADMIN' })).toBe(false);
    expect(canFavourite(null)).toBe(false);
    expect(canFavourite(undefined)).toBe(false);
  });
});

describe('loading the favourites', () => {
  it('loads every page, 50 at a time', async () => {
    const page = (n: number) => ({
      ids: Array.from({ length: n === 3 ? 20 : 50 }, (_, i) => `p${n}-${i}`),
      total: 120,
    });
    const api = makeApi({ fetchPage: jest.fn(async (n: number) => page(n)) });
    const store = createFavouritesStore(api);

    await store.load();

    expect(PAGE_LIMIT).toBe(50);
    expect(api.fetchPage.mock.calls.map(([n]) => n)).toEqual([1, 2, 3]);
    expect(store.getSnapshot().status).toBe('ready');
    expect(store.getSnapshot().ids.size).toBe(120);
    expect(store.isFavourite('p2-7')).toBe(true);
    expect(store.isFavourite('other')).toBe(false);
  });

  it('stops on an empty page even if the total says there is more', async () => {
    const api = makeApi({
      fetchPage: jest
        .fn()
        .mockResolvedValueOnce({ ids: ['a'], total: 500 })
        .mockResolvedValueOnce({ ids: [], total: 500 }),
    });
    const store = createFavouritesStore(api);

    await store.load();

    expect(api.fetchPage).toHaveBeenCalledTimes(2);
    expect(store.getSnapshot().status).toBe('ready');
  });

  it('loads once: a second call does nothing', async () => {
    const api = makeApi();
    const store = createFavouritesStore(api);

    await store.load();
    await store.load();

    expect(api.fetchPage).toHaveBeenCalledTimes(1);
  });

  it('does not load twice at the same time', async () => {
    const gate = deferred<{ ids: string[]; total: number }>();
    const api = makeApi({ fetchPage: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const first = store.load();
    const second = store.load();
    gate.resolve({ ids: ['a'], total: 1 });
    await Promise.all([first, second]);

    expect(api.fetchPage).toHaveBeenCalledTimes(1);
  });

  it('goes to error when the load fails, and tries again on the next call', async () => {
    const api = makeApi({
      fetchPage: jest
        .fn()
        .mockRejectedValueOnce(networkError())
        .mockResolvedValueOnce({ ids: ['a'], total: 1 }),
    });
    const store = createFavouritesStore(api);

    await store.load();
    expect(store.getSnapshot().status).toBe('error');

    await store.load();
    expect(store.getSnapshot().status).toBe('ready');
    expect(store.isFavourite('a')).toBe(true);
  });

  it('tells the listeners when it changes', async () => {
    const store = createFavouritesStore(makeApi());
    const listener = jest.fn();
    const unsubscribe = store.subscribe(listener);

    await store.load();
    expect(listener).toHaveBeenCalled();

    listener.mockClear();
    unsubscribe();
    store.clear();
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('tapping the heart', () => {
  it('changes the heart at once, before the request is answered', async () => {
    const gate = deferred();
    const api = makeApi({ save: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const tap = store.toggle('p1');
    expect(store.isFavourite('p1')).toBe(true);
    expect(api.save).toHaveBeenCalledWith('p1');

    gate.resolve();
    await expect(tap).resolves.toEqual({ ok: true, favourite: true });
    expect(store.isFavourite('p1')).toBe(true);
  });

  it('removes with DELETE when the provider already is a favourite', async () => {
    const api = makeApi({ fetchPage: jest.fn().mockResolvedValue({ ids: ['p1'], total: 1 }) });
    const store = createFavouritesStore(api);
    await store.load();

    const result = await store.toggle('p1');

    expect(api.remove).toHaveBeenCalledWith('p1');
    expect(api.save).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, favourite: false });
    expect(store.isFavourite('p1')).toBe(false);
  });

  it('puts the heart back when saving fails', async () => {
    const error = networkError();
    const gate = deferred();
    const api = makeApi({ save: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const tap = store.toggle('p1');
    expect(store.isFavourite('p1')).toBe(true);
    gate.reject(error);

    await expect(tap).resolves.toEqual({ ok: false, favourite: false, error });
    expect(store.isFavourite('p1')).toBe(false);
  });

  it('puts the heart back when removing fails', async () => {
    const api = makeApi({
      fetchPage: jest.fn().mockResolvedValue({ ids: ['p1'], total: 1 }),
      remove: jest.fn().mockRejectedValue(networkError()),
    });
    const store = createFavouritesStore(api);
    await store.load();

    const result = await store.toggle('p1');

    expect(result).toMatchObject({ ok: false, favourite: true });
    expect(store.isFavourite('p1')).toBe(true);
  });

  it('ignores a second tap while the request of the same provider runs', async () => {
    const gate = deferred();
    const api = makeApi({ save: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const first = store.toggle('p1');
    const second = await store.toggle('p1');

    expect(second).toEqual({ ok: 'busy', favourite: true });
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(api.remove).not.toHaveBeenCalled();

    gate.resolve();
    await first;
    // The provider is free again.
    await expect(store.toggle('p1')).resolves.toEqual({ ok: true, favourite: false });
  });

  it('lets two different providers go at the same time', async () => {
    const api = makeApi();
    const store = createFavouritesStore(api);

    await Promise.all([store.toggle('p1'), store.toggle('p2')]);

    expect(store.getSnapshot().ids).toEqual(new Set(['p1', 'p2']));
  });

  it('keeps a tap made while the list is still loading', async () => {
    const gate = deferred<{ ids: string[]; total: number }>();
    const api = makeApi({ fetchPage: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const loading = store.load();
    await store.toggle('new');
    gate.resolve({ ids: ['old'], total: 1 });
    await loading;

    expect(store.getSnapshot().ids).toEqual(new Set(['old', 'new']));
  });

  it('keeps a removal made while the list is still loading', async () => {
    const gate = deferred<{ ids: string[]; total: number }>();
    const api = makeApi({ fetchPage: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const loading = store.load();
    await store.toggle('old'); // not known yet: it is saved
    await store.toggle('old'); // and removed again
    gate.resolve({ ids: ['old', 'other'], total: 2 });
    await loading;

    expect(store.getSnapshot().ids).toEqual(new Set(['other']));
  });
});

describe('logout', () => {
  it('forgets every favourite', async () => {
    const api = makeApi({ fetchPage: jest.fn().mockResolvedValue({ ids: ['p1'], total: 1 }) });
    const store = createFavouritesStore(api);
    await store.load();

    store.clear();

    expect(store.getSnapshot()).toEqual({ status: 'idle', ids: new Set() });
  });

  it('drops the answer of a load that was started for the previous client', async () => {
    const gate = deferred<{ ids: string[]; total: number }>();
    const api = makeApi({ fetchPage: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const loading = store.load();
    store.clear();
    gate.resolve({ ids: ['someone-elses'], total: 1 });
    await loading;

    expect(store.getSnapshot().ids.size).toBe(0);
    expect(store.getSnapshot().status).toBe('idle');
  });

  it('does not put a heart back for the previous client after a failed request', async () => {
    const gate = deferred();
    const api = makeApi({ save: jest.fn(() => gate.promise) });
    const store = createFavouritesStore(api);

    const tap = store.toggle('p1');
    store.clear();
    gate.reject(networkError());
    await tap;

    expect(store.getSnapshot().ids.size).toBe(0);
  });

  it('can load again for the next client', async () => {
    const api = makeApi({ fetchPage: jest.fn().mockResolvedValue({ ids: ['p9'], total: 1 }) });
    const store = createFavouritesStore(api);
    await store.load();
    store.clear();

    await store.load();

    expect(store.isFavourite('p9')).toBe(true);
    expect(api.fetchPage).toHaveBeenCalledTimes(2);
  });
});

describe('the messages', () => {
  it('has a short French message for each failure', () => {
    expect(favouriteErrorMessage(networkError(), false)).toBe(favouriteStrings.failedAdd);
    expect(favouriteErrorMessage(networkError(), true)).toBe(favouriteStrings.failedRemove);
    expect(
      favouriteErrorMessage(new ApiError({ status: 404, code: 'NOT_FOUND', message: 'x' }), false),
    ).toBe(favouriteStrings.notFound);
    expect(favouriteErrorMessage(new Error('boom'), false)).toBe(favouriteStrings.failedAdd);
  });

  it('labels the heart for a screen reader with the name of the provider', () => {
    expect(favouriteStrings.add('Sami Trabelsi')).toBe('Ajouter Sami Trabelsi aux favoris');
    expect(favouriteStrings.remove('Sami Trabelsi')).toBe('Retirer Sami Trabelsi des favoris');
  });
});

describe('the requests', () => {
  const fetchMock = jest.fn();
  const API = 'http://192.168.1.20:3000';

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

  it('GETs a page of 50 and keeps the ids and the total', async () => {
    answer(200, { items: [{ id: 'p1' }, { id: 'p2' }], page: 2, limit: 50, total: 52 });

    await expect(favouritesApi.fetchPage(2)).resolves.toEqual({ ids: ['p1', 'p2'], total: 52 });

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`${API}/api/favourites?page=2&limit=50`);
    expect(init.method).toBe('GET');
  });

  it('refuses a wrong answer', async () => {
    answer(200, { items: [{ id: 1 }], total: 1 });

    await expect(favouritesApi.fetchPage(1)).rejects.toMatchObject({ code: 'INVALID_RESPONSE' });
  });

  it('PUTs to save and DELETEs to remove, on the id of the provider profile', async () => {
    answer(200, { providerId: 'p 1', favourite: true });
    await favouritesApi.save('p 1');
    expect(fetchMock.mock.calls[0][0]).toBe(`${API}/api/favourites/p%201`);
    expect(fetchMock.mock.calls[0][1].method).toBe('PUT');

    answer(200, { providerId: 'p1', favourite: false });
    await favouritesApi.remove('p1');
    expect(fetchMock.mock.calls[1][0]).toBe(`${API}/api/favourites/p1`);
    expect(fetchMock.mock.calls[1][1].method).toBe('DELETE');
    expect(fetchMock.mock.calls[1][1].body).toBeUndefined();
  });

  it('throws the error of the API', async () => {
    answer(404, { error: { code: 'NOT_FOUND', message: 'Provider not found.' } });

    await expect(favouritesApi.save('gone')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
});
