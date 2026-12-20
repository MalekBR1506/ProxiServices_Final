import {
  adjustCounts,
  alertsBadge,
  categoryOf,
  chipCount,
  isUrgent,
  NO_UNREAD,
  withPinned,
} from '@/lib/notification-categories';

const counts = { bookings: 2, reviews: 1, reports: 0, account: 3 };

describe('the category of a notification', () => {
  it('follows the type, and a message has none', () => {
    expect(categoryOf('BOOKING_ACCEPTED')).toBe('bookings');
    expect(categoryOf('REVIEW_RECEIVED')).toBe('reviews');
    expect(categoryOf('REPORT_STATUS_CHANGED')).toBe('reports');
    expect(categoryOf('ACCOUNT_WARNING')).toBe('account');
    expect(categoryOf('SOMETHING_NEW')).toBe('account');
    expect(categoryOf('MESSAGE_RECEIVED')).toBeNull();
  });

  it('puts warnings and suspensions first, in red', () => {
    expect(isUrgent('ACCOUNT_WARNING')).toBe(true);
    expect(isUrgent('PROVIDER_SUSPENDED')).toBe(true);
    expect(isUrgent('BOOKING_ACCEPTED')).toBe(false);
  });
});

describe('the counts', () => {
  it('adds the four categories for "Tout"', () => {
    expect(chipCount(counts, 'all')).toBe(6);
    expect(chipCount(counts, 'reviews')).toBe(1);
  });

  it('adds the unread messages on the Alertes tab', () => {
    expect(alertsBadge(counts, 4)).toBe(10);
    expect(alertsBadge(NO_UNREAD, 0)).toBe(0);
  });

  it('moves one category at a time, never below zero, and ignores a message', () => {
    expect(adjustCounts(counts, 'BOOKING_ACCEPTED', -1).bookings).toBe(1);
    expect(adjustCounts(counts, 'REPORT_STATUS_CHANGED', -1).reports).toBe(0);
    expect(adjustCounts(counts, 'MESSAGE_RECEIVED', -1)).toBe(counts);
  });
});

describe('the warnings on top', () => {
  it('shows them once, before the rest', () => {
    const warning = { id: 'w' };
    expect(withPinned([warning], [{ id: 'a' }, warning, { id: 'b' }]).map((i) => i.id)).toEqual([
      'w',
      'a',
      'b',
    ]);
  });
});
