import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { UNREAD_COUNT_PATH, type NotificationsPage } from '@/lib/notifications';

// The number of unread notifications of the logged-in user, shared by the tab badge and the
// notifications screen:  const { unreadCount, setUnreadCount, adjustUnread } = useUnread();
//  - It is loaded when the tabs open and each time the app comes back to the foreground.
//  - The screen of the list keeps it exact (the list answer carries `unreadCount`) and moves it by one
//    when a notification is marked as read.
// Only the role tabs that have a notifications tab wrap their screens in it (components/navigation/RoleTabs.tsx).
type UnreadValue = {
  unreadCount: number;
  setUnreadCount: (count: number) => void;
  // Adds `delta` (negative to remove), never going below 0.
  adjustUnread: (delta: number) => void;
  // Asks the server again. A failure keeps the number that is shown.
  refreshUnread: () => Promise<void>;
};

const UnreadContext = createContext<UnreadValue | null>(null);

export function useUnread(): UnreadValue {
  const value = useContext(UnreadContext);
  if (!value) throw new Error('useUnread must be used inside <NotificationsProvider>');
  return value;
}

export function NotificationsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { token } = useAuth();
  const [unreadCount, setCount] = useState(0);
  // An answer that arrives after a newer one (or after the user changed) is dropped.
  const generation = useRef(0);

  const setUnreadCount = useCallback((count: number) => {
    generation.current += 1;
    setCount(Math.max(0, count));
  }, []);

  const adjustUnread = useCallback((delta: number) => {
    generation.current += 1;
    setCount((previous) => Math.max(0, previous + delta));
  }, []);

  const refreshUnread = useCallback(async () => {
    if (!token) return;
    const mine = ++generation.current;
    try {
      const body = await api.get<NotificationsPage>(UNREAD_COUNT_PATH);
      if (mine === generation.current) setCount(Math.max(0, body.unreadCount));
    } catch {
      // The badge keeps the number it has: a failed refresh is not worth a message.
    }
  }, [token]);

  // First load, and each time the app returns to the foreground.
  useEffect(() => {
    Promise.resolve().then(refreshUnread);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refreshUnread();
    });
    return () => {
      generation.current += 1;
      subscription.remove();
    };
  }, [refreshUnread]);

  const value = useMemo(
    () => ({ unreadCount, setUnreadCount, adjustUnread, refreshUnread }),
    [unreadCount, setUnreadCount, adjustUnread, refreshUnread],
  );

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}
