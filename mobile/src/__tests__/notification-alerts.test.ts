import {
  alertsFor,
  collectNew,
  POLL_INTERVAL_MS,
  tappedNotification,
} from '@/lib/notification-alerts';
import type { AppNotification } from '@/lib/notifications';

function item(id: string, over: Partial<AppNotification> = {}): AppNotification {
  return {
    id,
    type: 'BOOKING_ACCEPTED',
    title: 'Réservation acceptée',
    body: `Texte ${id}`,
    data: null,
    readAt: null,
    createdAt: '2026-12-01T08:51:00.000Z',
    ...over,
  };
}

const ids = (list: AppNotification[]) => list.map((entry) => entry.id);

describe('collectNew', () => {
  it('checks every 30 seconds', () => {
    expect(POLL_INTERVAL_MS).toBe(30_000);
  });

  it('shows nothing on the first check, and remembers what exists', () => {
    const result = collectNew([item('a'), item('b')], null);
    expect(result.fresh).toEqual([]);
    expect([...result.seen]).toEqual(['a', 'b']);
  });

  it('finds the unread ones that arrived since', () => {
    const result = collectNew([item('c'), item('a')], new Set(['a']));
    expect(ids(result.fresh)).toEqual(['c']);
  });

  it('does not show the same one twice', () => {
    const first = collectNew([item('b')], new Set(['a']));
    expect(collectNew([item('b')], first.seen).fresh).toEqual([]);
  });

  it('ignores a new one that is already read', () => {
    const read = item('c', { readAt: '2026-12-01T09:00:00.000Z' });
    expect(collectNew([read], new Set()).fresh).toEqual([]);
  });

  it('shows the first notification of a user who had none', () => {
    const first = collectNew([], null);
    expect(ids(collectNew([item('a')], first.seen).fresh)).toEqual(['a']);
  });

  it('keeps the ids that left the first page', () => {
    const result = collectNew([item('b')], new Set(['a']));
    expect(result.seen.has('a')).toBe(true);
  });
});

describe('alertsFor', () => {
  it('shows each one, the oldest first, with the title of its type', () => {
    expect(alertsFor([item('b', { type: 'REVIEW_RECEIVED' }), item('a')])).toEqual([
      {
        title: 'Réservation acceptée',
        body: 'Texte a',
        data: { id: 'a', type: 'BOOKING_ACCEPTED' },
      },
      { title: 'Nouvel avis', body: 'Texte b', data: { id: 'b', type: 'REVIEW_RECEIVED' } },
    ]);
  });

  it('shows up to three separately', () => {
    expect(alertsFor([item('c'), item('b'), item('a')])).toHaveLength(3);
  });

  it('sums up more than three', () => {
    expect(alertsFor([item('d'), item('c'), item('b'), item('a')])).toEqual([
      { title: 'ProxiService', body: 'Vous avez 4 nouvelles notifications.' },
    ]);
  });

  it('shows nothing for nothing', () => {
    expect(alertsFor([])).toEqual([]);
  });
});

describe('tappedNotification', () => {
  it('reads back what the alert carried', () => {
    const [alert] = alertsFor([item('a', { data: { bookingId: 'b1' } })]);
    expect(tappedNotification(alert.data)).toEqual({
      id: 'a',
      type: 'BOOKING_ACCEPTED',
      data: { bookingId: 'b1' },
    });
  });

  it('gives nothing for the summary, which is about no notification in particular', () => {
    expect(tappedNotification(undefined)).toBeNull();
    expect(tappedNotification({})).toBeNull();
  });
});
