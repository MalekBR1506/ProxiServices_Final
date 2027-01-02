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

import { loadUnreadMessages } from '@/components/chat/useUnreadMessages';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { subscribeChatRead } from '@/lib/chat-unread';
import { adjustCounts, NO_UNREAD, type UnreadByCategory } from '@/lib/notification-categories';
import { prepareLocalNotifications, showLocalNotifications } from '@/lib/local-notifications';
import {
  alertsFor,
  collectNew,
  POLL_INTERVAL_MS,
  POLL_TIMEOUT_MS,
} from '@/lib/notification-alerts';
import { notificationsPath, type NotificationsPage } from '@/lib/notifications';

// The number of unread notifications of the logged-in user, shared by the tab badge and the
// notifications screen:  const { unreadCount, arrivals, setUnreadCount, adjustUnread } = useUnread();
//  - While the app is open the server is asked every 30 s (and at once when the app comes back to the
//    front). The answer updates the badge, and a new notification is also shown by the phone
//    (lib/local-notifications.ts). In the background nothing is asked.
//  - The screen of the list keeps the count exact (the list answer carries `unreadCount`) and moves it
//    by one when a notification is marked as read.
// Only the role tabs that have a notifications tab wrap their screens in it (components/navigation/RoleTabs.tsx).
type UnreadValue = {
  unreadCount: number;
  // The unread notifications per category, without the messages.
  counts: UnreadByCategory;
  // Goes up each time new notifications arrive: the list reloads when it changes.
  arrivals: number;
  // With `counts` they are replaced too; with a count of 0 and no `counts` they all go to 0.
  setUnreadCount: (count: number, counts?: UnreadByCategory) => void;
  // Adds `delta` (negative to remove), never going below 0. `type` is the notification concerned.
  adjustUnread: (delta: number, type?: string) => void;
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
  const [counts, setCounts] = useState<UnreadByCategory>(NO_UNREAD);
  const [arrivals, setArrivals] = useState(0);
  // The count of an answer that is older than a newer change is dropped.
  const generation = useRef(0);

  const setUnreadCount = useCallback((count: number, next?: UnreadByCategory) => {
    generation.current += 1;
    setCount(Math.max(0, count));
    if (next) setCounts(next);
    else if (count === 0) setCounts(NO_UNREAD);
  }, []);

  const adjustUnread = useCallback((delta: number, type?: string) => {
    generation.current += 1;
    setCount((previous) => Math.max(0, previous + delta));
    if (type) setCounts((previous) => adjustCounts(previous, type, delta));
  }, []);

  useEffect(() => {
    if (!token) return;
    let stopped = false;
    let running = false;
    // The ids already known, for this login only (null until the first answer).
    let seen: Set<string> | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;

    const check = async () => {
      if (running) return;
      running = true;
      const mine = ++generation.current;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), POLL_TIMEOUT_MS);
      try {
        const body = await api.get<NotificationsPage>(notificationsPath(1), {
          signal: controller.signal,
        });
        if (stopped) return;
        if (mine === generation.current) {
          setCount(Math.max(0, body.unreadCount));
          if (body.unreadByCategory) setCounts(body.unreadByCategory);
        }
        // The Alertes badge adds the unread messages: they are asked each time, since a message does
        // not always make a notification (the Messages setting can be off).
        void loadUnreadMessages(token);
        const result = collectNew(body.items, seen);
        seen = result.seen;
        if (result.fresh.length > 0) {
          setArrivals((previous) => previous + 1);
          await showLocalNotifications(alertsFor(result.fresh));
        }
      } catch {
        // The badge keeps the number it has: the next check is in a few seconds.
      } finally {
        clearTimeout(timeout);
        running = false;
      }
    };

    const stop = () => {
      if (timer !== null) clearInterval(timer);
      timer = null;
    };
    const start = () => {
      stop();
      void check();
      timer = setInterval(() => void check(), POLL_INTERVAL_MS);
    };

    void prepareLocalNotifications();
    start();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') start();
      else stop();
    });

    // A chat that was just read lowers the badge without waiting for the next check.
    const unsubscribe = subscribeChatRead(() => void check());

    return () => {
      stopped = true;
      unsubscribe();
      stop();
      subscription.remove();
    };
  }, [token]);

  const value = useMemo(
    () => ({ unreadCount, counts, arrivals, setUnreadCount, adjustUnread }),
    [unreadCount, counts, arrivals, setUnreadCount, adjustUnread],
  );

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}
