import {
  bookAgainHref,
  appendBookings,
  canCancel,
  etaText,
  emptyContent,
  NO_BOOKINGS_EMPTY,
  canReview,
  reviewAccessibilityLabel,
  reviewHref,
  CANCEL_BODY,
  cancelAlertMessage,
  cancelErrorMessage,
  cancelPath,
  BOOKING_TABS,
  filterBookings,
  STATUS_BADGES,
  TAB_EMPTY,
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
        'ON_THE_WAY',
        'PENDING',
      ].sort(),
    );
    expect(STATUS_LABELS.IN_PROGRESS).toBe('En cours');
    expect(STATUS_LABELS.ON_THE_WAY).toBe('En route');
  });
});

describe('etaText', () => {
  it('gives the estimated minutes of a provider who is on the way', () => {
    expect(etaText({ status: 'ON_THE_WAY', etaMinutes: 15 })).toBe('Arrivée estimée dans 15 min');
  });

  it.each([null, undefined, 0, Number.NaN])('gives nothing without a usable time (%s)', (value) => {
    expect(etaText({ status: 'ON_THE_WAY', etaMinutes: value })).toBeNull();
  });

  it('gives nothing for another status, even with a time', () => {
    expect(etaText({ status: 'ACCEPTED', etaMinutes: 15 })).toBeNull();
    expect(etaText({ status: 'IN_PROGRESS', etaMinutes: 15 })).toBeNull();
  });

  it('is read by the screen reader after the status', () => {
    expect(bookingSpoken(booking({ status: 'ON_THE_WAY', etaMinutes: 12 }))).toContain(
      'En route, Arrivée estimée dans 12 min',
    );
  });
});

describe('the client can cancel', () => {
  it.each(['PENDING', 'ACCEPTED', 'ON_THE_WAY'] as const)('a booking that is %s', (status) => {
    expect(canCancel(status)).toBe(true);
  });

  it.each(['IN_PROGRESS', 'COMPLETED', 'DECLINED', 'CANCELLED'] as const)(
    'not a booking that is %s',
    (status) => {
      expect(canCancel(status)).toBe(false);
    },
  );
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
  ];
  const ids = (tab: Parameters<typeof filterBookings>[1]) =>
    filterBookings(all, tab).map((item) => item.id);

  it('shows the bookings to come, the finished ones and the cancelled ones', () => {
    expect(ids('upcoming')).toEqual(['p', 'a', 'i']);
    expect(ids('done')).toEqual(['c']);
    expect(ids('cancelled')).toEqual(['d', 'x']);
  });

  it('puts every booking in exactly one tab, and keeps the order', () => {
    const shown = BOOKING_TABS.flatMap((tab) => ids(tab.value));
    expect([...shown].sort()).toEqual(all.map((item) => item.id).sort());
  });

  it('gives an empty list when nothing matches', () => {
    expect(filterBookings([], 'upcoming')).toEqual([]);
  });

  it('has an empty text for every tab', () => {
    for (const tab of BOOKING_TABS) expect(TAB_EMPTY[tab.value].title).not.toBe('');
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
      expect(emptyContent(false, tab.value)).toEqual(NO_BOOKINGS_EMPTY);
    }
    expect(NO_BOOKINGS_EMPTY.title).toBe('Aucune réservation');
    expect(NO_BOOKINGS_EMPTY.actionLabel).toBe('Trouver un artisan');
  });

  it('only says what the tab is for when the client has bookings elsewhere', () => {
    const content = emptyContent(true, 'cancelled');
    expect(content).toEqual(TAB_EMPTY.cancelled);
    expect(content.actionLabel).toBeUndefined();
  });
});

describe('an expired request', () => {
  it('is in the cancelled tab and can not be cancelled or reviewed', () => {
    const expired = booking({ status: 'EXPIRED' });
    expect(filterBookings([expired], 'cancelled')).toEqual([expired]);
    expect(filterBookings([expired], 'upcoming')).toEqual([]);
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
