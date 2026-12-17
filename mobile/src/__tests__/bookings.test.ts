import {
  appendBookings,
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
  service: { id: 's1', title: 'Réparation de fuite', priceMin: '45.000', priceMax: '60.000' },
  ...overrides,
});

describe('bookingsPath', () => {
  it('asks for a page of 20', () => {
    expect(bookingsPath(1)).toBe('/api/bookings?page=1&limit=20');
    expect(bookingsPath(3)).toBe('/api/bookings?page=3&limit=20');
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
      ['ACCEPTED', 'CANCELLED', 'COMPLETED', 'DECLINED', 'IN_PROGRESS', 'PENDING'].sort(),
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
