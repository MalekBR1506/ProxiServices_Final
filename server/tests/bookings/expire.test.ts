import { beforeEach, describe, expect, it, vi } from 'vitest';

import { expireRequests, expiresAt } from '@/lib/booking/expire';

const { findMany, updateMany, notificationCreate } = vi.hoisted(() => ({
  findMany: vi.fn(),
  updateMany: vi.fn(),
  notificationCreate: vi.fn(),
}));
vi.mock('@/lib/prisma', () => {
  const tx = { booking: { updateMany }, notification: { create: notificationCreate } };
  return {
    prisma: {
      booking: { findMany },
      $transaction: (callback: (client: typeof tx) => unknown) => callback(tx),
    },
  };
});

const at = (iso: string) => new Date(iso);
const NOW = at('2026-12-19T12:00:00.000Z');

const request = (createdAt: string, scheduledAt: string, urgent = false) => ({
  id: 'b1',
  createdAt: at(createdAt),
  scheduledAt: at(scheduledAt),
  urgent,
  clientId: 'client-1',
  client: { name: 'Leila Karoui' },
  provider: { userId: 'provider-user-1', user: { name: 'Sami Trabelsi' } },
});

describe('expiresAt', () => {
  it('is 24 h after the request for a visit that is far', () => {
    expect(expiresAt(at('2026-12-19T08:00:00Z'), at('2026-12-25T08:00:00Z'))).toEqual(
      at('2026-12-20T08:00:00Z'),
    );
  });

  it('is 2 h before the visit when that comes first', () => {
    expect(expiresAt(at('2026-12-19T08:00:00Z'), at('2026-12-19T18:00:00Z'))).toEqual(
      at('2026-12-19T16:00:00Z'),
    );
  });

  it('is the visit itself for a request sent less than 2 h before it', () => {
    expect(expiresAt(at('2026-12-19T08:00:00Z'), at('2026-12-19T09:30:00Z'))).toEqual(
      at('2026-12-19T09:30:00Z'),
    );
  });
});

describe('expiresAt for an urgent request', () => {
  it('is 30 minutes after it was sent, whatever its time (which is the moment it was sent)', () => {
    const sent = at('2026-12-19T08:00:00Z');
    expect(expiresAt(sent, sent, true)).toEqual(at('2026-12-19T08:30:00Z'));
  });

  it('is not the visit time: that would expire it the moment it is sent', () => {
    const sent = at('2026-12-19T08:00:00Z');
    expect(expiresAt(sent, sent, true).getTime()).toBeGreaterThan(sent.getTime());
    expect(expiresAt(sent, sent, false)).toEqual(sent);
  });
});

describe('expireRequests', () => {
  beforeEach(() => {
    findMany.mockReset();
    updateMany.mockReset().mockResolvedValue({ count: 1 });
    notificationCreate.mockReset();
  });

  it('expires a due request and tells the client', async () => {
    findMany.mockResolvedValue([request('2026-12-18T11:00:00Z', '2026-12-25T08:00:00Z')]);

    await expireRequests({ clientId: 'client-1' }, NOW);

    expect(updateMany).toHaveBeenCalledWith({
      where: { id: 'b1', status: 'PENDING' },
      data: { status: 'EXPIRED' },
    });
    expect(notificationCreate).toHaveBeenCalledWith({
      data: {
        userId: 'client-1',
        type: 'BOOKING_EXPIRED',
        title: 'Demande expirée',
        body: "Sami Trabelsi n'a pas répondu à temps. Réservez un autre prestataire.",
        data: { bookingId: 'b1' },
      },
    });
  });

  it.each([
    ['exactly 24 h old', '2026-12-18T12:00:00.000Z', '2026-12-25T08:00:00.000Z', 1],
    ['1 ms short of 24 h old', '2026-12-18T12:00:00.001Z', '2026-12-25T08:00:00.000Z', 0],
    ['exactly 2 h before the visit', '2026-12-19T08:00:00.000Z', '2026-12-19T14:00:00.000Z', 1],
    ['1 ms more than 2 h before it', '2026-12-19T08:00:00.000Z', '2026-12-19T14:00:00.001Z', 0],
  ])('at the limit, a request %s', async (_, createdAt, scheduledAt, updates) => {
    findMany.mockResolvedValue([request(createdAt, scheduledAt)]);

    await expireRequests({}, NOW);

    expect(updateMany).toHaveBeenCalledTimes(updates);
  });

  it('keeps a request sent less than 2 h before the visit open', async () => {
    findMany.mockResolvedValue([request('2026-12-19T11:30:00Z', '2026-12-19T13:00:00Z')]);

    await expireRequests({}, NOW);

    expect(updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ['29 minutes old stays open', '2026-12-19T11:31:00.000Z', 0],
    ['exactly 30 minutes old expires', '2026-12-19T11:30:00.000Z', 1],
    ['31 minutes old expires', '2026-12-19T11:29:00.000Z', 1],
  ])('an urgent request %s', async (_, sent, updates) => {
    findMany.mockResolvedValue([request(sent, sent, true)]);

    await expireRequests({}, NOW);

    expect(updateMany).toHaveBeenCalledTimes(updates);
  });

  it('sends nothing when the request was answered in between', async () => {
    findMany.mockResolvedValue([request('2026-12-18T11:00:00Z', '2026-12-25T08:00:00Z')]);
    updateMany.mockResolvedValue({ count: 0 });

    await expireRequests({}, NOW);

    expect(notificationCreate).not.toHaveBeenCalled();
  });
});
