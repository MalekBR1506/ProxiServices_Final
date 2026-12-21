import i18n from '@/i18n';

import { api, ApiError } from './api';

// The favourite providers of the logged-in client: GET /api/favourites, PUT and DELETE
// /api/favourites/{providerId} (docs/api-contract.md, "Favourites"). `providerId` is the id of the provider
// PROFILE, the same id as provider/[id].
//
// One store for the whole app, so the same provider has the same heart on every screen. The ids are
// loaded once per client (every page of the list), a tap changes the heart at once and is sent after
// (optimistic), and the heart goes back if the request fails. The store is plain TypeScript with the
// network calls given to it, so it is tested without React or a network (__tests__/favourites.test.ts).

// Only a logged-in client has favourites: a provider, an admin and a logged-out user do not see the heart.
export function canFavourite(user: { role: string } | null | undefined): boolean {
  return user?.role === 'CLIENT';
}

export type FavouritesStatus = 'idle' | 'loading' | 'ready' | 'error';

export type FavouritesSnapshot = Readonly<{
  status: FavouritesStatus;
  ids: ReadonlySet<string>;
}>;

export type FavouritesApi = Readonly<{
  // One page of the list: the ids of the providers, and how many there are in all.
  fetchPage: (page: number) => Promise<{ ids: string[]; total: number }>;
  save: (providerId: string) => Promise<void>;
  remove: (providerId: string) => Promise<void>;
}>;

export type ToggleResult =
  // The request worked, `favourite` is the new state.
  | { ok: true; favourite: boolean }
  // The request failed: the heart is back to what it was.
  | { ok: false; favourite: boolean; error: unknown }
  // A request for this provider is already running: the tap was ignored.
  | { ok: 'busy'; favourite: boolean };

// The most the API gives in one page.
export const PAGE_LIMIT = 50;

export function createFavouritesStore(deps: FavouritesApi) {
  let snapshot: FavouritesSnapshot = { status: 'idle', ids: new Set() };
  const listeners = new Set<() => void>();
  // Providers that have a request running.
  const pending = new Set<string>();
  // What the client changed while the list was still loading: it wins over the list.
  const touched = new Map<string, boolean>();
  // Goes up at each clear(): an answer for a previous client is dropped.
  let generation = 0;

  const set = (next: FavouritesSnapshot) => {
    snapshot = next;
    for (const listener of listeners) listener();
  };
  const withId = (id: string, favourite: boolean): ReadonlySet<string> => {
    const ids = new Set(snapshot.ids);
    if (favourite) ids.add(id);
    else ids.delete(id);
    return ids;
  };

  async function readEverything(): Promise<Set<string>> {
    const ids = new Set<string>();
    let total = 0;
    for (let page = 1; ; page += 1) {
      const answer = await deps.fetchPage(page);
      total = answer.total;
      for (const id of answer.ids) ids.add(id);
      // An empty page stops the loop even if `total` says there is more (a list that changed meanwhile).
      if (answer.ids.length === 0 || page * PAGE_LIMIT >= total) return ids;
    }
  }

  return {
    getSnapshot: (): FavouritesSnapshot => snapshot,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    isFavourite: (providerId: string): boolean => snapshot.ids.has(providerId),

    // Loads every page of the list, once. Calling it again while it loads or after it worked does
    // nothing; after an error it tries again.
    async load(): Promise<void> {
      if (snapshot.status === 'loading' || snapshot.status === 'ready') return;
      const mine = generation;
      set({ status: 'loading', ids: snapshot.ids });
      try {
        const ids = await readEverything();
        if (mine !== generation) return;
        for (const [id, favourite] of touched) {
          if (favourite) ids.add(id);
          else ids.delete(id);
        }
        touched.clear();
        set({ status: 'ready', ids });
      } catch {
        if (mine !== generation) return;
        set({ status: 'error', ids: snapshot.ids });
      }
    },

    // The heart was tapped. The state changes at once; the request goes after; if it fails the state
    // goes back. A second tap on the same provider while its request runs is ignored.
    async toggle(providerId: string): Promise<ToggleResult> {
      const before = snapshot.ids.has(providerId);
      if (pending.has(providerId)) return { ok: 'busy', favourite: before };

      const mine = generation;
      const wanted = !before;
      pending.add(providerId);
      if (snapshot.status === 'loading') touched.set(providerId, wanted);
      set({ status: snapshot.status, ids: withId(providerId, wanted) });
      try {
        await (wanted ? deps.save(providerId) : deps.remove(providerId));
        return { ok: true, favourite: wanted };
      } catch (error) {
        if (mine === generation) {
          if (snapshot.status === 'loading') touched.set(providerId, before);
          set({ status: snapshot.status, ids: withId(providerId, before) });
        }
        return { ok: false, favourite: before, error };
      } finally {
        pending.delete(providerId);
      }
    },

    // Logout (or another client): forget everything.
    clear(): void {
      generation += 1;
      pending.clear();
      touched.clear();
      set({ status: 'idle', ids: new Set() });
    },
  };
}

export type FavouritesStore = ReturnType<typeof createFavouritesStore>;

// ---------- the real calls ----------

function isPage(value: unknown): value is { items: { id: string }[]; total: number } {
  if (typeof value !== 'object' || value === null) return false;
  const { items, total } = value as Record<string, unknown>;
  return (
    typeof total === 'number' &&
    Array.isArray(items) &&
    items.every(
      (item) =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as { id?: unknown }).id === 'string',
    )
  );
}

export const favouritesApi: FavouritesApi = {
  async fetchPage(page) {
    const answer = await api.get<unknown>(`/api/favourites?page=${page}&limit=${PAGE_LIMIT}`);
    if (!isPage(answer)) {
      throw new ApiError({
        status: 200,
        code: 'INVALID_RESPONSE',
        message: 'Unexpected answer of the server',
      });
    }
    return { ids: answer.items.map((item) => item.id), total: answer.total };
  },
  async save(providerId) {
    await api.put(`/api/favourites/${encodeURIComponent(providerId)}`);
  },
  async remove(providerId) {
    await api(`/api/favourites/${encodeURIComponent(providerId)}`, { method: 'DELETE' });
  },
};

// The one store of the app.
export const favourites = createFavouritesStore(favouritesApi);

// ---------- the texts ----------

// The texts live in the dictionaries (src/i18n/*.json, group "favourites"), read in the current
// language each time. The heart button reads the labels with the `t` of useTranslation().
export const favouriteStrings = {
  add: (name: string) => i18n.t('favourites.add', { name }),
  remove: (name: string) => i18n.t('favourites.remove', { name }),
  get failedAdd() {
    return i18n.t('favourites.failedAdd');
  },
  get failedRemove() {
    return i18n.t('favourites.failedRemove');
  },
  get notFound() {
    return i18n.t('favourites.notFound');
  },
};

// The short message when a tap failed (the `favourite` of the result is the state the heart went back to).
export function favouriteErrorMessage(error: unknown, wasFavourite: boolean): string {
  if (error instanceof ApiError && error.code === 'NOT_FOUND') return favouriteStrings.notFound;
  return wasFavourite ? favouriteStrings.failedRemove : favouriteStrings.failedAdd;
}
