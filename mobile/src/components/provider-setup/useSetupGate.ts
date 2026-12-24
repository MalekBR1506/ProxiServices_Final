import { usePathname, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';

import { needsWizard } from '@/lib/provider-setup';
import type { User } from '@/lib/session';

import { useProviderSetup } from './useProviderSetup';

export const SETUP_ROUTE = '/provider-setup';

// Called once by the root navigator: a logged-in provider whose required steps are not done is sent to
// the wizard, right after the sign-up and again at every launch until they are. It sends the provider
// there once per login; a failed request (no network) never blocks the app.
export function useSetupGate(user: User | null) {
  const isProvider = user?.role === 'PROVIDER';
  const { state } = useProviderSetup(isProvider);
  const router = useRouter();
  const pathname = usePathname();
  const sentFor = useRef<string | null>(null);

  useEffect(() => {
    if (!isProvider || user === null || state.status !== 'ready') return;
    if (sentFor.current === user.id) return;
    sentFor.current = user.id;
    if (needsWizard(state.setup) && pathname !== SETUP_ROUTE) router.replace(SETUP_ROUTE);
  }, [isProvider, user, state, pathname, router]);
}
