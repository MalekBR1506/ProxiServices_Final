import { describeNotification, isUnread, type AppNotification } from './notifications';

// Which notifications are new since the last check, and what to show for them. No React and no native
// module here, so everything is tested in __tests__/notification-alerts.test.ts.

// How often the app asks the server while it is open.
export const POLL_INTERVAL_MS = 30_000;
// A check that gets no answer is cancelled, so the next one can run.
export const POLL_TIMEOUT_MS = 20_000;

// More than this many at once are shown as one summary, so the phone is not flooded.
const MAX_ALERTS = 3;

export type LocalAlert = {
  title: string;
  body: string;
  // What a tap on the alert needs: the id of the notification, its type and its data.
  data?: Record<string, string>;
};

// `seen` is null on the first check after the login: what already exists is only remembered, so old
// unread notifications do not all pop up. After that, an unread notification that was never seen is new.
export function collectNew(
  items: readonly AppNotification[],
  seen: ReadonlySet<string> | null,
): { fresh: AppNotification[]; seen: Set<string> } {
  const fresh = seen === null ? [] : items.filter((item) => isUnread(item) && !seen.has(item.id));
  const next = new Set(seen ?? []);
  items.forEach((item) => next.add(item.id));
  return { fresh, seen: next };
}

// What to show for the new ones (given newest first, shown oldest first).
export function alertsFor(fresh: readonly AppNotification[]): LocalAlert[] {
  if (fresh.length > MAX_ALERTS) {
    return [{ title: 'ProxiService', body: `Vous avez ${fresh.length} nouvelles notifications.` }];
  }
  return [...fresh].reverse().map((item) => ({
    title: describeNotification(item).title,
    body: item.body,
    data: { ...item.data, id: item.id, type: item.type },
  }));
}

// The notification behind a tapped alert, from the data the phone gives back. null for an alert that
// is not about one notification (the summary).
export function tappedNotification(
  data: Record<string, unknown> | undefined,
): Pick<AppNotification, 'id' | 'type' | 'data'> | null {
  const { id, type, bookingId, providerId } = data ?? {};
  if (typeof id !== 'string' || typeof type !== 'string') return null;
  return {
    id,
    type,
    data: {
      ...(typeof bookingId === 'string' ? { bookingId } : {}),
      ...(typeof providerId === 'string' ? { providerId } : {}),
    },
  };
}
