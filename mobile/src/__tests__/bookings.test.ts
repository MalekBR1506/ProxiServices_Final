import {
  bookAgainHref,
  appendBookings,
  canCancel,
  emptyContent,
  NO_BOOKINGS_EMPTY,
  canReview,
  reviewAccessibilityLabel,
  reviewHref,
  CANCEL_BODY,
  cancelAlertMessage,
  cancelErrorMessage,
  cancelPath,
  BOOKING_TAB_ROWS,
  BOOKING_TABS,
  filterBookings,
  STATUS_BADGES,
  BOOKING_TAB_STRINGS,
  firstTab,
  tabSpoken,
  bookingSpoken,
  bookingsPath,
  bookingWhen,
  hasMoreBookings,
  priceRange,
  serviceTitle,
  STATUS_LABELS,
  type ClientBooking,
} from '@/lib/bookings';

const booking = (overrides: Partial<ClientBooking> = {}): ClientBooking => ({
  id: 'b1',
  status: 'PENDING',
  scheduledAt: new Date(2026, 11, 2, 9, 30).toISOString(),
  address: '12 rue de Marseille, Tunis',
  description: 'Fuite sous le lavabo',
  provider: { id: 'p1', name: 'Karim Ben Salah' },
  categorySlug: 'plumbing',
  review: null,
  service: { id: 's1', title: 'Réparation de fuite', priceMin: '45.000', priceMax: '60.000' },
  ...overrides,
});

describe('bookingsPath', () => {
  it('asks for a page of 50, the biggest the API gives', () => {
    expect(bookingsPath(1)).toBe('/api/bookings?page=1&limit=50');
    expect(bookingsPath(3)).toBe('/api/bookings?page=3&limit=50');
  });
});

describe('appendBookings', () => {
  it('adds the next page after the rows already shown', () => {
    const result = appendBookings([booking({ id: 'a' })], [booking({ id: 'b' })]);
    expect(result.map((item) => item.id)).toEqual(['a', 'b']);
  });

  it('does not add a booking twice', () => {
    const result = appendBookings(
      [booking({ id: 'a' }), booking({ id: 'b' })],
      [booking({ id: 'b' }), booking({ id: 'c' })],
    );
    expect(result.map((item) => item.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('hasMoreBookings', () => {
  it('is true while fewer rows than the total are shown', () => {
    expect(hasMoreBookings(20, 45)).toBe(true);
    expect(hasMoreBookings(45, 45)).toBe(false);
    expect(hasMoreBookings(0, 0)).toBe(false);
  });
});

describe('bookingWhen', () => {
  it('writes the day, the date and the 24 hour time in French', () => {
    // 2 December 2026 is a Wednesday.
    expect(bookingWhen(new Date(2026, 11, 2, 9, 30).toISOString())).toBe('mer. 2 déc. · 09:30');
    expect(bookingWhen(new Date(2026, 0, 31, 18, 5).toISOString())).toBe('sam. 31 janv. · 18:05');
  });

  it('gives an empty text for a date that can not be read', () => {
    expect(bookingWhen('not a date')).toBe('');
  });
});

describe('serviceTitle', () => {
  it('uses the title of the service, or a generic text', () => {
    expect(serviceTitle(booking())).toBe('Réparation de fuite');
    expect(serviceTitle(booking({ service: null }))).toBe('Service à préciser');
  });
});

describe('priceRange', () => {
  const withPrices = (priceMin: string | null, priceMax: string | null) =>
    booking({ service: { id: 's', title: 'x', priceMin, priceMax } });

  it('shows a range, a single price or nothing', () => {
    expect(priceRange(withPrices('45.000', '60.000'))).toBe('45 - 60 DT');
    expect(priceRange(withPrices('45.000', '45.000'))).toBe('45 DT');
    expect(priceRange(withPrices('45.000', null))).toBe('45 DT');
    expect(priceRange(withPrices(null, '60.000'))).toBe('60 DT');
    expect(priceRange(withPrices(null, null))).toBeNull();
    expect(priceRange(booking({ service: null }))).toBeNull();
  });

  it('keeps three digits for a price with millimes', () => {
    expect(priceRange(withPrices('12.500', '20.000'))).toBe('12,500 - 20 DT');
  });

  it('ignores a price that is not a number', () => {
    expect(priceRange(withPrices('abc', null))).toBeNull();
  });
});

describe('STATUS_LABELS', () => {
  it('has a French label for every status', () => {
    expect(Object.keys(STATUS_LABELS).sort()).toEqual(
      [
        'ACCEPTED',
        'CANCELLED',
        'COMPLETED',
        'DECLINED',
        'EXPIRED',
        'IN_PROGRESS',
        'PENDING',
      ].sort(),
    );
    expect(STATUS_LABELS.IN_PROGRESS).toBe('En cours');
  });
});

describe('bookingSpoken', () => {
  it('reads the provider, the service, the date, the status and the price', () => {
    expect(bookingSpoken(booking())).toBe(
      'Karim Ben Salah, Réparation de fuite, mer. 2 déc. · 09:30, En attente, 45 - 60 DT',
    );
  });

  it('leaves out what is missing', () => {
    expect(bookingSpoken(booking({ service: null, scheduledAt: 'bad' }))).toBe(
      'Karim Ben Salah, Service à préciser, En attente',
    );
  });
});

describe('STATUS_BADGES', () => {
  it('has a badge for every status, with an icon', () => {
    expect(Object.keys(STATUS_BADGES).sort()).toEqual(Object.keys(STATUS_LABELS).sort());
    for (const badge of Object.values(STATUS_BADGES)) expect(badge.icon).toBeTruthy();
  });

  it('colours a waiting booking, a booking that goes on, and one that will not happen', () => {
    expect(STATUS_BADGES.PENDING.variant).toBe('warning');
    expect(STATUS_BADGES.ACCEPTED.variant).toBe('good');
    expect(STATUS_BADGES.IN_PROGRESS.variant).toBe('good');
    expect(STATUS_BADGES.COMPLETED.variant).toBe('good');
    expect(STATUS_BADGES.DECLINED.variant).toBe('neutral');
    expect(STATUS_BADGES.CANCELLED.variant).toBe('neutral');
  });
});

describe('filterBookings', () => {
  const all = [
    booking({ id: 'p', status: 'PENDING' }),
    booking({ id: 'a', status: 'ACCEPTED' }),
    booking({ id: 'i', status: 'IN_PROGRESS' }),
    booking({ id: 'c', status: 'COMPLETED' }),
    booking({ id: 'd', status: 'DECLINED' }),
    booking({ id: 'x', status: 'CANCELLED' }),
    booking({ id: 'e', status: 'EXPIRED' }),
  ];
  const ids = (tab: Parameters<typeof filterBookings>[1]) =>
    filterBookings(all, tab).map((item) => item.id);

  it('shows one step of the life of a booking per chip', () => {
    expect(ids('pending')).toEqual(['p']);
    expect(ids('accepted')).toEqual(['a']);
    expect(ids('active')).toEqual(['i']);
    expect(ids('done')).toEqual(['c']);
    expect(ids('cancelled')).toEqual(['x']);
    expect(ids('declined')).toEqual(['d']);
    expect(ids('expired')).toEqual(['e']);
  });

  it('puts every booking in exactly one chip', () => {
    const shown = BOOKING_TABS.flatMap((tab) => ids(tab));
    expect([...shown].sort()).toEqual(all.map((item) => item.id).sort());
  });

  it('has seven chips on two lines: what is active, then what is finished', () => {
    expect(BOOKING_TAB_ROWS).toEqual([
      ['pending', 'accepted', 'active'],
      ['done', 'cancelled', 'declined', 'expired'],
    ]);
    expect(BOOKING_TABS).toHaveLength(7);
  });

  it('says the name and the count of a chip to a screen reader', () => {
    expect(tabSpoken('Acceptées', 2)).toBe('Acceptées, 2');
  });

  it('uses the short Arabic words of the design owner', () => {
    const ar = BOOKING_TAB_STRINGS.ar;
    expect([ar.done.label, ar.cancelled.label, ar.declined.label, ar.expired.label]).toEqual([
      'مكتملة',
      'ملغاة',
      'مرفوضة',
      'انتهت',
    ]);
  });

  it('opens on the first chip that has a booking', () => {
    expect(firstTab(all)).toBe('pending');
    expect(firstTab([booking({ status: 'COMPLETED' })])).toBe('done');
    expect(firstTab([])).toBe('pending');
    expect(firstTab([booking({ status: 'EXPIRED' })])).toBe('expired');
    expect(firstTab([booking({ status: 'DECLINED' }), booking({ status: 'COMPLETED' })])).toBe(
      'done',
    );
  });

  it('has a label and an empty text for every chip, in the three languages', () => {
    for (const locale of ['fr', 'ar', 'en'] as const) {
      for (const tab of BOOKING_TABS) {
        const texts = BOOKING_TAB_STRINGS[locale][tab];
        expect([texts.label, texts.emptyTitle, texts.emptyText]).not.toContain('');
      }
    }
  });
});

describe('cancel', () => {
  it('can be done while the booking is waiting or accepted, and not after', () => {
    expect(canCancel('PENDING')).toBe(true);
    expect(canCancel('ACCEPTED')).toBe(true);
    for (const status of ['IN_PROGRESS', 'COMPLETED', 'DECLINED', 'CANCELLED'] as const) {
      expect(canCancel(status)).toBe(false);
    }
  });

  it('calls the status route with the CANCELLED status', () => {
    expect(cancelPath('seed-booking-02')).toBe('/api/bookings/seed-booking-02/status');
    expect(cancelPath('a/b')).toBe('/api/bookings/a%2Fb/status');
    expect(CANCEL_BODY).toEqual({ status: 'CANCELLED' });
  });

  it('names the booking in the confirmation', () => {
    expect(cancelAlertMessage(booking())).toBe(
      'Karim Ben Salah · Réparation de fuite\nmer. 2 déc. · 09:30',
    );
    expect(cancelAlertMessage(booking({ service: null, scheduledAt: 'bad' }))).toBe(
      'Karim Ben Salah · Service à préciser',
    );
  });

  it('explains a failure in French', () => {
    expect(cancelErrorMessage('INVALID_TRANSITION')).toBe(
      'Cette réservation ne peut plus être annulée.',
    );
    expect(cancelErrorMessage('NOT_FOUND')).toBe('Réservation introuvable.');
    expect(cancelErrorMessage('NETWORK_ERROR')).toBe(
      'Impossible de joindre le serveur. Vérifiez votre connexion.',
    );
    expect(cancelErrorMessage('SOMETHING_ELSE')).toBe('Une erreur est survenue.');
  });
});

describe('review', () => {
  it('is offered for a finished booking that has no review', () => {
    expect(canReview(booking({ status: 'COMPLETED' }))).toBe(true);
  });

  it('is not offered when a review exists or the booking is not finished', () => {
    expect(canReview(booking({ status: 'COMPLETED', review: { id: 'r1' } }))).toBe(false);
    for (const status of ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'DECLINED', 'CANCELLED'] as const) {
      expect(canReview(booking({ status }))).toBe(false);
    }
  });

  it('opens the review screen of the booking', () => {
    expect(reviewHref('b1')).toEqual({
      pathname: '/review/[bookingId]',
      params: { bookingId: 'b1' },
    });
  });

  it('tells a screen reader whose booking it is', () => {
    expect(reviewAccessibilityLabel(booking())).toBe('Laisser un avis pour Karim Ben Salah');
  });
});

describe('emptyContent', () => {
  it('sends a client without any booking to the search', () => {
    for (const tab of BOOKING_TABS) {
      expect(emptyContent(false, tab)).toEqual(NO_BOOKINGS_EMPTY);
    }
    expect(NO_BOOKINGS_EMPTY.title).toBe('Aucune réservation');
    expect(NO_BOOKINGS_EMPTY.actionLabel).toBe('Trouver un artisan');
  });

  it('only says what the tab is for when the client has bookings elsewhere', () => {
    const content = emptyContent(true, 'cancelled');
    expect(content.title).toBe(BOOKING_TAB_STRINGS.fr.cancelled.emptyTitle);
    expect(content.actionLabel).toBeUndefined();
  });
});

describe('an expired request', () => {
  it('is in the expired tab and can not be cancelled or reviewed', () => {
    const expired = booking({ status: 'EXPIRED' });
    expect(filterBookings([expired], 'expired')).toEqual([expired]);
    expect(filterBookings([expired], 'cancelled')).toEqual([]);
    expect(filterBookings([expired], 'pending')).toEqual([]);
    expect(canCancel(expired.status)).toBe(false);
    expect(canReview(expired)).toBe(false);
  });

  it('leads to the search of the same trade', () => {
    expect(bookAgainHref({ categorySlug: 'plumbing' })).toEqual({
      pathname: '/search',
      params: { category: 'plumbing' },
    });
    expect(bookAgainHref({ categorySlug: null })).toBe('/search');
  });
});
