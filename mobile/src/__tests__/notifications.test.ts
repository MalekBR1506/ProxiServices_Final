import i18n from '@/i18n';
import {
  appendItems,
  badgeLabel,
  describeNotification,
  notificationTexts,
  hasMore,
  isUnread,
  markAllReadLocally,
  markReadLocally,
  notificationBookingId,
  notificationHref,
  notificationsPath,
  readPath,
  restoreReadAt,
  restoreUnread,
  rowAccessibilityLabel,
  tabAccessibilityLabel,
  type AppNotification,
} from '@/lib/notifications';

function item(id: string, over: Partial<AppNotification> = {}): AppNotification {
  return {
    id,
    type: 'BOOKING_ACCEPTED',
    title: 'Réservation acceptée',
    body: 'Sami T. a accepté votre demande.',
    data: { bookingId: `booking-${id}` },
    readAt: null,
    createdAt: '2026-12-01T08:51:00.000Z',
    ...over,
  };
}

describe('paths', () => {
  it('asks for a page of 20', () => {
    expect(notificationsPath(2)).toBe('/api/notifications?page=2&limit=20');
  });
  it('builds the read path', () => {
    expect(readPath('cm4nt0001')).toBe('/api/notifications/cm4nt0001/read');
    expect(readPath('a/b')).toBe('/api/notifications/a%2Fb/read');
  });
});

describe('describeNotification', () => {
  it.each([
    ['BOOKING_REQUESTED', 'Nouvelle demande'],
    ['BOOKING_ACCEPTED', 'Réservation acceptée'],
    ['BOOKING_DECLINED', 'Réservation refusée'],
    ['BOOKING_STARTED', 'Intervention commencée'],
    ['BOOKING_COMPLETED', 'Intervention terminée'],
    ['BOOKING_CANCELLED', 'Réservation annulée'],
    ['REVIEW_RECEIVED', 'Nouvel avis'],
  ])('%s -> %s', (type, title) => {
    expect(describeNotification({ type, title: 'x' }).title).toBe(title);
  });

  it('shows the server title and a bell for a type it does not know', () => {
    expect(describeNotification({ type: 'PROVIDER_APPROVED', title: 'Compte validé' })).toEqual({
      title: 'Compte validé',
      icon: 'bell',
    });
  });

  it('does not take a property of Object as a type', () => {
    expect(describeNotification({ type: 'constructor', title: 'Titre' }).title).toBe('Titre');
  });
});

describe('badgeLabel', () => {
  it.each([
    [0, null],
    [-1, null],
    [Number.NaN, null],
    [1, '1'],
    [9, '9'],
    [99, '99'],
    [100, '99+'],
    [2500, '99+'],
    [3.7, '3'],
  ])('%s -> %s', (count, label) => {
    expect(badgeLabel(count)).toBe(label);
  });
});

describe('tabAccessibilityLabel', () => {
  it('is only the title when nothing is unread', () => {
    expect(tabAccessibilityLabel('Alertes', 0)).toBe('Alertes');
  });
  it('says how many are unread', () => {
    expect(tabAccessibilityLabel('Alertes', 1)).toBe('Alertes, 1 non lue');
    expect(tabAccessibilityLabel('Alertes', 3)).toBe('Alertes, 3 non lues');
  });
});

describe('read state', () => {
  it('tells unread from read', () => {
    expect(isUnread(item('a'))).toBe(true);
    expect(isUnread(item('a', { readAt: '2026-12-01T09:00:00.000Z' }))).toBe(false);
  });

  it('marks only the given notification as read', () => {
    const next = markReadLocally([item('a'), item('b')], 'a', '2026-12-02T00:00:00.000Z');
    expect(next[0].readAt).toBe('2026-12-02T00:00:00.000Z');
    expect(next[1].readAt).toBeNull();
  });

  it('keeps the first readAt', () => {
    const first = '2026-12-01T09:00:00.000Z';
    const next = markReadLocally([item('a', { readAt: first })], 'a', '2026-12-02T00:00:00.000Z');
    expect(next[0].readAt).toBe(first);
  });

  it('puts a notification back as unread', () => {
    const read = markReadLocally([item('a')], 'a', '2026-12-02T00:00:00.000Z');
    expect(restoreReadAt(read, 'a', null)[0].readAt).toBeNull();
  });
});

describe('mark all', () => {
  const first = '2026-12-01T09:00:00.000Z';
  const list = [item('a'), item('b', { readAt: first }), item('c')];

  it('marks the unread ones and keeps the first readAt of the others', () => {
    const next = markAllReadLocally(list, '2026-12-02T00:00:00.000Z');
    expect(next.map((entry) => entry.readAt)).toEqual([
      '2026-12-02T00:00:00.000Z',
      first,
      '2026-12-02T00:00:00.000Z',
    ]);
  });

  it('puts back only those it had marked', () => {
    const next = markAllReadLocally(list, '2026-12-02T00:00:00.000Z');
    const back = restoreUnread(next, new Set(['a', 'c']));
    expect(back.map((entry) => entry.readAt)).toEqual([null, first, null]);
  });
});

describe('paging', () => {
  it('appends a page without a duplicate', () => {
    const next = appendItems([item('a'), item('b')], [item('b'), item('c')]);
    expect(next.map((entry) => entry.id)).toEqual(['a', 'b', 'c']);
  });
  it('knows when there is more', () => {
    expect(hasMore(20, 25)).toBe(true);
    expect(hasMore(25, 25)).toBe(false);
    expect(hasMore(0, 0)).toBe(false);
  });
});

describe('where a tap goes', () => {
  it('reads the booking id', () => {
    expect(notificationBookingId(item('a'))).toBe('booking-a');
    expect(notificationBookingId({ data: null })).toBeNull();
    expect(notificationBookingId({ data: {} })).toBeNull();
    expect(notificationBookingId({ data: { bookingId: '' } })).toBeNull();
  });
  it('has no screen to open yet (I8 is not merged)', () => {
    const data = { bookingId: 'b1' };
    expect(notificationHref({ type: 'BOOKING_ACCEPTED', data })).toBeNull();
    expect(notificationHref({ type: 'MESSAGE_RECEIVED', data: null })).toBeNull();
    expect(notificationHref({ type: 'MESSAGE_RECEIVED', data })).toEqual({
      pathname: '/chat/[bookingId]',
      params: { bookingId: 'b1' },
    });
  });
});

describe('rowAccessibilityLabel', () => {
  it('starts with "Non lue" for an unread one', () => {
    expect(rowAccessibilityLabel(item('a'), 'il y a 5 min')).toBe(
      'Non lue. Réservation acceptée. Sami T. a accepté votre demande.. il y a 5 min',
    );
  });
  it('does not for a read one', () => {
    const read = item('a', { readAt: '2026-12-01T09:00:00.000Z' });
    expect(rowAccessibilityLabel(read, 'hier').startsWith('Réservation acceptée.')).toBe(true);
  });
});

describe('notificationTexts: the text in the language of the app', () => {
  const base = { type: 'BOOKING_ACCEPTED', title: 'Titre du serveur', body: 'Corps du serveur' };

  it('builds the title and the body from the key and the values of the server', () => {
    const texts = notificationTexts({
      ...base,
      data: {
        key: 'notifications.BOOKING_ACCEPTED',
        params: { provider: 'Sami Trabelsi' },
      },
    });
    expect(texts).toEqual({
      title: 'Réservation acceptée',
      body: 'Sami Trabelsi a accepté votre demande.',
    });
  });

  it('follows the language: the same notification in English and in Arabic', () => {
    const data = {
      key: 'notifications.REVIEW_RECEIVED',
      params: { client: 'Leila K.', rating: 4 },
    };
    const item = { type: 'REVIEW_RECEIVED', title: 'x', body: 'y', data };
    const en = notificationTexts(item, (key, values) => i18n.t(key, { ...values, lng: 'en' }));
    const ar = notificationTexts(item, (key, values) => i18n.t(key, { ...values, lng: 'ar' }));
    expect(en).toEqual({ title: 'New review', body: 'Leila K. left a review of 4/5.' });
    expect(ar.title).toBe('تقييم جديد');
    expect(ar.body).toContain('Leila K.');
    expect(ar.body).toContain('4/5');
  });

  it('uses the title of the type and the text of the server for a row without a key', () => {
    expect(notificationTexts({ ...base, data: { bookingId: 'b1' } })).toEqual({
      title: 'Réservation acceptée',
      body: 'Corps du serveur',
    });
  });

  it('shows the text of the server when the key is not in the dictionaries', () => {
    expect(
      notificationTexts({
        type: 'PROVIDER_APPROVED',
        title: 'Compte validé',
        body: 'Bienvenue',
        data: { key: 'notifications.PROVIDER_APPROVED', params: {} },
      }),
    ).toEqual({ title: 'Compte validé', body: 'Bienvenue' });
  });

  it('has a title and a body for each key the server can send, in the three languages', () => {
    const keys = [
      ...['REQUESTED', 'ACCEPTED', 'DECLINED', 'STARTED', 'COMPLETED', 'CANCELLED', 'EXPIRED'].map(
        (name) => `BOOKING_${name}`,
      ),
      'REVIEW_RECEIVED',
      'MESSAGE_RECEIVED',
      'REPORT_IN_REVIEW',
      'REPORT_RESOLVED',
      'REPORT_REJECTED',
    ];
    for (const lng of ['fr', 'ar', 'en']) {
      for (const key of keys) {
        for (const part of ['title', 'body']) {
          expect(i18n.exists(`notifications.${key}.${part}`, { lng })).toBe(true);
        }
      }
    }
  });
});

describe('rowAccessibilityLabel', () => {
  it('starts with the translated word for unread', () => {
    const label = rowAccessibilityLabel(item('n1'), 'il y a 5 min', (key) =>
      i18n.t(key, { lng: 'en' }),
    );
    expect(label.startsWith('Unread. ')).toBe(true);
  });
});
