import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import type { ProviderListItem } from '@/components/search/types';
import { favourites } from '@/lib/favourites';

import {
  afterRefreshFailure,
  canRefresh,
  favouritesErrorMessage,
  fetchFavouriteProviders,
  visibleFavourites,
} from './list';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; items: readonly ProviderListItem[] };

// The data of "Mes favoris": loaded when the screen opens, on `retry`, on a pull (`refresh`) and,
// quietly, every time the screen comes back in front (a heart may have been added on another screen).
// The rows shown follow the shared store of the hearts, so a removal is instant.
export function useFavouriteList() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const snapshot = useSyncExternalStore(favourites.subscribe, favourites.getSnapshot);
  // The first focus is the opening of the screen: the effect below already loads the list then.
  const opened = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchFavouriteProviders(controller.signal).then(
      (items) => {
        if (!controller.signal.aborted) setState({ status: 'ready', items });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: favouritesErrorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [attempt]);

  useFocusEffect(
    useCallback(() => {
      if (!opened.current) {
        opened.current = true;
        return undefined;
      }
      const controller = new AbortController();
      fetchFavouriteProviders(controller.signal).then(
        (items) => {
          if (!controller.signal.aborted) {
            setState({ status: 'ready', items });
            setNotice(null);
          }
        },
        () => {
          // Keep what is on screen.
        },
      );
      return () => controller.abort();
    }, []),
  );

  const retry = () => {
    setState({ status: 'loading' });
    setNotice(null);
    setAttempt((current) => current + 1);
  };

  const refresh = async () => {
    if (!canRefresh(state.status, refreshing)) return;
    setRefreshing(true);
    setNotice(null);
    try {
      setState({ status: 'ready', items: await fetchFavouriteProviders() });
    } catch (error) {
      const outcome = afterRefreshFailure(state.status, favouritesErrorMessage(error));
      if (outcome.status === 'error' && outcome.message !== null) {
        setState({ status: 'error', message: outcome.message });
      }
      setNotice(outcome.notice);
    } finally {
      setRefreshing(false);
    }
  };

  const rows =
    state.status === 'ready'
      ? visibleFavourites(state.items, snapshot.ids, snapshot.status === 'ready')
      : [];

  return { state, rows, retry, refresh, refreshing, notice };
}
