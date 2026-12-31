import { useFocusEffect } from 'expo-router';
import { useCallback, useSyncExternalStore } from 'react';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { UNREAD_MESSAGES_PATH } from '@/lib/chat';
import { refreshUnread, subscribeUnread, unreadCount, type UnreadAnswer } from '@/lib/chat-unread';

export function loadUnreadMessages(token: string): Promise<void> {
  return refreshUnread(token, () => api.get<UnreadAnswer>(UNREAD_MESSAGES_PATH));
}

// The unread messages of one booking. Asked again each time the screen comes to the front, and by
// NotificationsProvider when a new notification arrives.
export function useUnreadMessages(bookingId: string): number {
  const { token } = useAuth();
  const count = useSyncExternalStore(subscribeUnread, () => unreadCount(bookingId));

  useFocusEffect(
    useCallback(() => {
      if (token) void loadUnreadMessages(token);
    }, [token]),
  );

  return count;
}
