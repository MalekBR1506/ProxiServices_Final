// The number of unread chat messages per booking (GET /api/messages/unread), shared by every Message
// button. No React and no network here, so it is tested in __tests__/chat-unread.test.ts.

export type UnreadAnswer = { items: { bookingId: string; count: number }[] };

let counts: ReadonlyMap<string, number> = new Map();
// Whose counts these are: the token of the login.
let owner: string | null = null;
// Goes up when the counts change locally: an answer asked for before that is out of date.
let generation = 0;
let pending: { generation: number; done: Promise<void> } | null = null;

const listeners = new Set<() => void>();
const readListeners = new Set<() => void>();

function publish(next: ReadonlyMap<string, number>) {
  counts = next;
  listeners.forEach((listener) => listener());
}

export function subscribeUnread(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function unreadCount(bookingId: string): number {
  return counts.get(bookingId) ?? 0;
}

export function totalUnread(): number {
  let total = 0;
  for (const count of counts.values()) total += count;
  return total;
}

// Asks the server again. Several buttons asking at the same time make one request. A failure keeps
// the numbers that are shown.
export function refreshUnread(token: string, fetcher: () => Promise<UnreadAnswer>): Promise<void> {
  if (owner !== token) {
    owner = token;
    generation += 1;
    publish(new Map());
  }
  if (pending && pending.generation === generation) return pending.done;

  const mine = generation;
  const done = fetcher()
    .then(
      (answer) => {
        if (mine !== generation) return;
        publish(new Map(answer.items.map((item) => [item.bookingId, item.count])));
      },
      () => {},
    )
    .finally(() => {
      if (pending?.done === done) pending = null;
    });
  pending = { generation: mine, done };
  return done;
}

// Told when a chat was marked as read, so the notification badge can be updated at once.
export function subscribeChatRead(listener: () => void): () => void {
  readListeners.add(listener);
  return () => {
    readListeners.delete(listener);
  };
}

// The messages of this booking were just marked as read.
export function chatRead(bookingId: string): void {
  generation += 1;
  const next = new Map(counts);
  next.delete(bookingId);
  publish(next);
  readListeners.forEach((listener) => listener());
}
