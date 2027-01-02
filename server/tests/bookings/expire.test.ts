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

const request = (createdAt: string, scheduledAt: string) => ({
  id: 'b1',
  createdAt: at(createdAt),
  scheduledAt: at(scheduledAt),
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
        data: expect.objectContaining({ bookingId: 'b1', key: 'notifications.BOOKING_EXPIRED' }),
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

  it('sends nothing when the request was answered in between', async () => {
    findMany.mockResolvedValue([request('2026-12-18T11:00:00Z', '2026-12-25T08:00:00Z')]);
    updateMany.mockResolvedValue({ count: 0 });

    await expireRequests({}, NOW);

    expect(notificationCreate).not.toHaveBeenCalled();
  });
});
