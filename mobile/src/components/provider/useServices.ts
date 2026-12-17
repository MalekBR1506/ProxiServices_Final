import { useEffect, useState } from 'react';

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
// `retry` or `reload`. `upsert` and `remove` update the list on screen after an add, an edit or a
// delete, without asking the server again.
export function useServices() {
  const [state, setState] = useState<State>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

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
    setAttempt((current) => current + 1);
  };

  // Loads again and keeps the list on screen meanwhile (for example after a service that was gone).
  const reload = () => setAttempt((current) => current + 1);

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

  return { state, retry, reload, upsert, remove };
}
