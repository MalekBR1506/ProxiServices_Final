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
import { useRouter } from 'expo-router';
import { AppState } from 'react-native';

import { loadUnreadMessages } from '@/components/chat/useUnreadMessages';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { subscribeChatRead } from '@/lib/chat-unread';
import {
  onLocalNotificationTap,
  prepareLocalNotifications,
  showLocalNotifications,
} from '@/lib/local-notifications';
import {
  alertsFor,
  collectNew,
  POLL_INTERVAL_MS,
  POLL_TIMEOUT_MS,
  tappedNotification,
} from '@/lib/notification-alerts';
import {
  notificationHref,
  notificationsPath,
  readPath,
  type NotificationsPage,
} from '@/lib/notifications';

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
  // Goes up each time new notifications arrive: the list reloads when it changes.
  arrivals: number;
  setUnreadCount: (count: number) => void;
  // Adds `delta` (negative to remove), never going below 0.
  adjustUnread: (delta: number) => void;
};

const UnreadContext = createContext<UnreadValue | null>(null);

export function useUnread(): UnreadValue {
  const value = useContext(UnreadContext);
  if (!value) throw new Error('useUnread must be used inside <NotificationsProvider>');
  return value;
}

export function NotificationsProvider({ children }: Readonly<{ children: ReactNode }>) {
  const { token } = useAuth();
  const router = useRouter();
  const [unreadCount, setCount] = useState(0);
  const [arrivals, setArrivals] = useState(0);
  // The count of an answer that is older than a newer change is dropped.
  const generation = useRef(0);

  const setUnreadCount = useCallback((count: number) => {
    generation.current += 1;
    setCount(Math.max(0, count));
  }, []);

  const adjustUnread = useCallback((delta: number) => {
    generation.current += 1;
    setCount((previous) => Math.max(0, previous + delta));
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
        if (mine === generation.current) setCount(Math.max(0, body.unreadCount));
        const result = collectNew(body.items, seen);
        seen = result.seen;
        if (result.fresh.length > 0) {
          setArrivals((previous) => previous + 1);
          // A new message changes the badges of the Message buttons.
          void loadUnreadMessages(token);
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

  // A tap on an alert of the phone does what a tap in the list does: mark as read, and open.
  useEffect(() => {
    if (!token) return;
    return onLocalNotificationTap((data) => {
      const tapped = tappedNotification(data);
      if (tapped === null) return;
      api.patch(readPath(tapped.id)).then(
        () => adjustUnread(-1),
        // It stays unread: the next check keeps the badge right.
        () => undefined,
      );
      const href = notificationHref(tapped);
      if (href !== null) router.push(href);
    });
  }, [token, router, adjustUnread]);

  const value = useMemo(
    () => ({ unreadCount, arrivals, setUnreadCount, adjustUnread }),
    [unreadCount, arrivals, setUnreadCount, adjustUnread],
  );

  return <UnreadContext.Provider value={value}>{children}</UnreadContext.Provider>;
}
