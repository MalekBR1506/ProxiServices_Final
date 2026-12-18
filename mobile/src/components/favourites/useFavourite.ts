import * as Haptics from 'expo-haptics';
import { useEffect, useSyncExternalStore } from 'react';

import { useToast } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { canFavourite, favouriteErrorMessage, favourites } from '@/lib/favourites';

// Keeps the store of the favourites in step with who is logged in: a client loads the list (once), anyone
// else, or nobody, clears it. Mounted once, in the root layout.
export function useFavouritesSync(): void {
  const { user } = useAuth();
  const isClient = canFavourite(user);
  const userId = user?.id ?? null;

  useEffect(() => {
    if (isClient) {
      void favourites.load();
    } else {
      favourites.clear();
    }
    // Another client logging in on the same phone starts from an empty store.
    return () => favourites.clear();
  }, [isClient, userId]);
}

// The heart of one provider: whether to show it (a logged-in client only), whether it is on, and the tap.
// The tap is optimistic: the heart changes at once, a light haptic plays, and if the request fails the
// heart goes back and a short message is shown.
export function useFavourite(providerId: string) {
  const { user } = useAuth();
  const toast = useToast();
  const snapshot = useSyncExternalStore(favourites.subscribe, favourites.getSnapshot);

  const toggle = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
    const result = await favourites.toggle(providerId);
    if (result.ok === false) {
      toast.show(favouriteErrorMessage(result.error, result.favourite), 'error');
    }
    // The list could not be loaded at the start: try again now that the client is using the hearts.
    if (favourites.getSnapshot().status === 'error') void favourites.load();
  };

  return { visible: canFavourite(user), favourite: snapshot.ids.has(providerId), toggle };
}
