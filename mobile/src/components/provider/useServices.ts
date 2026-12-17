import { useEffect, useState } from 'react';

import { afterRefreshFailure, canRefresh, refreshNotice, refreshStrings } from './refresh';
import { fetchServices, listErrorMessage, type ProviderService } from './services';

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; services: readonly ProviderService[] };

// Same order as the server (by title).
function sorted(services: readonly ProviderService[]): ProviderService[] {
  return [...services].sort((a, b) => a.title.localeCompare(b.title, 'fr'));
}

// The list of the services of the logged-in provider. Loaded when the screen opens, and again on
// `retry`. `upsert` and `remove` update the list on screen after an add, an edit or a
// delete, without asking the server again.
export function useServices() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchServices(controller.signal).then(
      (services) => {
        if (!controller.signal.aborted) setState({ status: 'ready', services: sorted(services) });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          setState({ status: 'error', message: listErrorMessage(error) });
        }
      },
    );
    return () => controller.abort();
  }, [attempt]);

  const retry = () => {
    setState({ status: 'loading' });
    setNotice(null);
    setAttempt((current) => current + 1);
  };

  // The pull to refresh, and the reload after a service that was already gone: quiet, the list stays on
  // screen meanwhile. If it fails the list stays and `notice` says why; on the error screen the error
  // message is updated.
  const refresh = async () => {
    if (!canRefresh(state.status, refreshing)) return;
    setRefreshing(true);
    setNotice(null);
    try {
      const services = await fetchServices();
      setState({ status: 'ready', services: sorted(services) });
    } catch (error) {
      const outcome = afterRefreshFailure(state, listErrorMessage(error));
      setState(outcome.state);
      setNotice(
        outcome.notice === null
          ? null
          : refreshNotice(refreshStrings.servicesFailed, outcome.notice),
      );
    } finally {
      setRefreshing(false);
    }
  };

  const upsert = (service: ProviderService) => {
    setState((current) => {
      if (current.status !== 'ready') return current;
      const others = current.services.filter((item) => item.id !== service.id);
      return { status: 'ready', services: sorted([...others, service]) };
    });
  };

  const remove = (id: string) => {
    setState((current) => {
      if (current.status !== 'ready') return current;
      return { status: 'ready', services: current.services.filter((item) => item.id !== id) };
    });
  };

  return { state, retry, refresh, refreshing, notice, upsert, remove };
}

export type ServicesHook = ReturnType<typeof useServices>;
