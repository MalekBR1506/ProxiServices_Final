import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

import { useAuth } from '@/lib/auth';
import { createPoller } from '@/lib/chat';
import { subscribeUnread, totalUnread } from '@/lib/chat-unread';
import { POLL_INTERVAL_MS } from '@/lib/notification-alerts';

import { loadUnreadMessages } from './useUnreadMessages';

// The unread messages of every conversation. Asked again while the screen is in front: with message
// notifications turned off, nothing else says that a message arrived.
export function useUnreadTotal(): number {
  const { token } = useAuth();
  const total = useSyncExternalStore(subscribeUnread, totalUnread);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      const poller = createPoller(() => loadUnreadMessages(token), POLL_INTERVAL_MS);
      poller.start();
      return poller.stop;
    }, [token]),
  );

  return total;
}
