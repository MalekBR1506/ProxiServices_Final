import { describe, expect, it, vi } from 'vitest';

import {
  bookingNotificationText,
  NOTIFICATION_TYPES,
  notify,
  notifyBookingRequested,
  notifyReviewReceived,
  notifyStatusChanged,
  reviewNotificationText,
  STATUS_NOTIFICATIONS,
  type BookingParties,
} from '../../lib/notifications';

const booking: BookingParties = {
  id: 'booking-1',
  clientId: 'client-1',
  client: { name: 'Leila Karoui' },
  provider: { userId: 'provider-user-1', user: { name: 'Sami Trabelsi' } },
};

function fakeDb() {
  const create = vi.fn().mockResolvedValue({});
  // Nobody turned anything off.
  const user = {
    findUnique: vi.fn(async () => ({ notifyMessages: true, notifyBookingUpdates: true })),
  };
  return { db: { notification: { create }, user }, create };
}

describe('notify', () => {
  it('creates one notification with what it is given', async () => {
    const { db, create } = fakeDb();

    await notify(db, 'user-1', 'BOOKING_ACCEPTED', 'Titre', 'Corps', { bookingId: 'b1' });

    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        type: 'BOOKING_ACCEPTED',
        title: 'Titre',
        body: 'Corps',
        data: { bookingId: 'b1' },
      },
    });
  });

  it('works without data, and lets a database error go up', async () => {
    const { db, create } = fakeDb();
    await notify(db, 'user-1', 'REVIEW_RECEIVED', 'T', 'B');
    expect(create.mock.calls[0][0].data.data).toBeUndefined();

    create.mockRejectedValueOnce(new Error('down'));
    await expect(notify(db, 'user-1', 'REVIEW_RECEIVED', 'T', 'B')).rejects.toThrow('down');
  });
});

describe('the types of the contract', () => {
  it('are the eight of docs/api-contract.md', () => {
    expect([...NOTIFICATION_TYPES]).toEqual([
      'BOOKING_REQUESTED',
      'BOOKING_ACCEPTED',
      'BOOKING_DECLINED',
      'BOOKING_STARTED',
      'BOOKING_COMPLETED',
      'BOOKING_CANCELLED',
      'BOOKING_EXPIRED',
      'REVIEW_RECEIVED',
      'REPORT_STATUS_CHANGED',
      'MESSAGE_RECEIVED',
    ]);
  });

  it('tell the client what the provider did, and the provider when the client cancels', () => {
    expect(STATUS_NOTIFICATIONS).toEqual({
      ACCEPTED: { type: 'BOOKING_ACCEPTED', to: 'client' },
      DECLINED: { type: 'BOOKING_DECLINED', to: 'client' },
      IN_PROGRESS: { type: 'BOOKING_STARTED', to: 'client' },
      COMPLETED: { type: 'BOOKING_COMPLETED', to: 'client' },
      CANCELLED: { type: 'BOOKING_CANCELLED', to: 'provider' },
    });
  });

  it('each have a French title and body, with the right name in it', () => {
    const names = { client: 'Leila Karoui', provider: 'Sami Trabelsi' };
    const bookingTypes = NOTIFICATION_TYPES.filter(
      (item) =>
        item !== 'REVIEW_RECEIVED' &&
        item !== 'REPORT_STATUS_CHANGED' &&
        item !== 'MESSAGE_RECEIVED',
    );
    for (const type of bookingTypes) {
      const text = bookingNotificationText(type, names);
      expect(text.title).not.toBe('');
      expect(text.body).toMatch(
        type === 'BOOKING_REQUESTED' || type === 'BOOKING_CANCELLED'
          ? /Leila K\./
          : /Sami Trabelsi/,
      );
    }
    expect(reviewNotificationText('Leila Karoui', 5)).toEqual({
      title: 'Nouvel avis',
      body: 'Leila K. a laissé un avis de 5/5.',
    });
  });

  it('show the client as first name and initial, never the full name', () => {
    const text = bookingNotificationText('BOOKING_REQUESTED', {
      client: 'Leila Ben Karoui',
      provider: 'Sami Trabelsi',
    });
    expect(text.body).toContain('Leila K.');
    expect(text.body).not.toContain('Ben');
  });
});

describe('an urgent request', () => {
  const names = { client: 'Leila Karoui', provider: 'Sami Trabelsi' };

  it('has its own title, and the provider is told it is urgent', async () => {
    expect(bookingNotificationText('BOOKING_REQUESTED', names, { urgent: true })).toEqual({
      title: 'Demande urgente',
      body: 'Leila K. a besoin de vous tout de suite.',
    });
    const { db, create } = fakeDb();
    await notifyBookingRequested(db, { ...booking, urgent: true });
    expect(create.mock.calls[0][0].data).toMatchObject({
      type: 'BOOKING_REQUESTED',
      title: 'Demande urgente',
      data: { bookingId: 'booking-1', urgent: true },
    });
  });

  it('is told to the client with the arrival time in Tunisia time', () => {
    const text = bookingNotificationText('BOOKING_ACCEPTED', names, {
      urgent: true,
      arrivalAt: new Date('2026-12-07T14:30:00.000Z'),
    });
    expect(text.body).toBe('Sami Trabelsi a accepté votre demande urgente et arrive vers 15:30.');
  });

  it('is not marked urgent when it is a normal booking', async () => {
    const { db, create } = fakeDb();
    await notifyBookingRequested(db, booking);
    expect(create.mock.calls[0][0].data.data).toEqual({ bookingId: 'booking-1' });
    expect(bookingNotificationText('BOOKING_REQUESTED', names).title).toBe('Nouvelle demande');
  });
});

describe('who is told', () => {
  it('a new booking is told to the provider user, not to the provider profile', async () => {
    const { db, create } = fakeDb();
    await notifyBookingRequested(db, booking);
    expect(create.mock.calls[0][0].data).toMatchObject({
      userId: 'provider-user-1',
      type: 'BOOKING_REQUESTED',
      data: { bookingId: 'booking-1' },
    });
  });

  it('an accepted booking is told to the client, a cancelled one to the provider', async () => {
    const { db, create } = fakeDb();
    await notifyStatusChanged(db, booking, 'ACCEPTED');
    await notifyStatusChanged(db, booking, 'CANCELLED');
    expect(create.mock.calls.map((call) => [call[0].data.userId, call[0].data.type])).toEqual([
      ['client-1', 'BOOKING_ACCEPTED'],
      ['provider-user-1', 'BOOKING_CANCELLED'],
    ]);
  });

  it('a new review is told to the provider user', async () => {
    const { db, create } = fakeDb();
    await notifyReviewReceived(
      db,
      { bookingId: 'booking-1', rating: 3 },
      'Leila Karoui',
      'provider-user-1',
    );
    expect(create.mock.calls[0][0].data).toMatchObject({
      userId: 'provider-user-1',
      type: 'REVIEW_RECEIVED',
      body: 'Leila K. a laissé un avis de 3/5.',
      data: { bookingId: 'booking-1' },
    });
  });
});
