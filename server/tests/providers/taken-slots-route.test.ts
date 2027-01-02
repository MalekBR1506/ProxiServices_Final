import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/[id]/taken-slots/route';

const { expireRequests } = vi.hoisted(() => ({ expireRequests: vi.fn(async () => undefined) }));
vi.mock('@/lib/booking/expire', () => ({ expireRequests }));

const prismaMock = vi.hoisted(() => ({
  providerProfile: { findFirst: vi.fn() },
  booking: { findMany: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const get = (query: string, id = 'profile-1') =>
  GET(new Request(`http://localhost/api/providers/${id}/taken-slots${query}`), {
    params: Promise.resolve({ id }),
  });

beforeEach(() => {
  prismaMock.providerProfile.findFirst.mockReset().mockResolvedValue({ id: 'profile-1' });
  prismaMock.booking.findMany.mockReset().mockResolvedValue([]);
});

describe('GET /api/providers/[id]/taken-slots', () => {
  it('expires the due requests of that provider and day first', async () => {
    await get('?day=2026-12-24');

    expect(expireRequests).toHaveBeenCalledWith({
      providerId: 'profile-1',
      scheduledAt: {
        gte: new Date('2026-12-24T00:00:00.000+01:00'),
        lt: new Date('2026-12-25T00:00:00.000+01:00'),
      },
    });
  });

  it('gives the booked times of the day, and nothing about who booked', async () => {
    prismaMock.booking.findMany.mockResolvedValue([
      { scheduledAt: new Date('2026-12-24T08:00:00.000Z') },
      { scheduledAt: new Date('2026-12-24T13:30:00.000Z') },
    ]);

    const response = await get('?day=2026-12-24');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      day: '2026-12-24',
      taken: ['2026-12-24T08:00:00.000Z', '2026-12-24T13:30:00.000Z'],
    });
  });

  it('looks at the day in Tunisia time, and only at active bookings of this provider', async () => {
    await get('?day=2026-12-24');

    expect(prismaMock.booking.findMany.mock.calls[0][0].where).toEqual({
      providerId: 'profile-1',
      status: { in: ['PENDING', 'ACCEPTED', 'ON_THE_WAY', 'IN_PROGRESS'] },
      scheduledAt: {
        gte: new Date('2026-12-23T23:00:00.000Z'),
        lt: new Date('2026-12-24T23:00:00.000Z'),
      },
    });
  });

  it('answers 404 for a provider that can not be booked', async () => {
    prismaMock.providerProfile.findFirst.mockResolvedValue(null);

    const response = await get('?day=2026-12-24');

    expect(response.status).toBe(404);
    expect(prismaMock.providerProfile.findFirst.mock.calls[0][0].where).toEqual({
      id: 'profile-1',
      status: 'APPROVED',
    });
    expect(prismaMock.booking.findMany).not.toHaveBeenCalled();
  });

  it.each(['', '?day=', '?day=24-12-2026', '?day=2026-13-01', '?day=2026-02-30'])(
    'answers 400 to "%s"',
    async (query) => {
      const response = await get(query);

      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
      expect(prismaMock.booking.findMany).not.toHaveBeenCalled();
    },
  );
});
