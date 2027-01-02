import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/reviews/[id]/reply/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// A reply and its notification are saved together or not at all: when the notification can not be
// created, the reply is not kept. (A separate file, because it replaces the notification helper.)
vi.mock('@/lib/notifications', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/notifications')>()),
  notifyReviewReplied: vi.fn().mockRejectedValue(new Error('notification down')),
}));

beforeEach(resetDb);
afterAll(disconnectDb);

describe('a reply whose notification fails (real database)', () => {
  it('is rolled back: the review has no reply and the route fails', async () => {
    const { user: providerUser } = await createUser({ role: 'PROVIDER' });
    const provider = await prisma.providerProfile.create({
      data: {
        userId: providerUser.id,
        bio: 'Plombier.',
        phone: '+21698765432',
        delegation: 'Ben Arous',
        status: 'APPROVED',
      },
    });
    const { user: client } = await createUser();
    const booking = await prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: provider.id,
        scheduledAt: new Date('2026-12-01T09:00:00.000Z'),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        status: 'COMPLETED',
      },
    });
    const review = await prisma.review.create({
      data: {
        bookingId: booking.id,
        clientId: client.id,
        providerId: provider.id,
        rating: 5,
        comment: 'Très bien.',
      },
    });
    const token = await signToken({ userId: providerUser.id, role: 'PROVIDER' });

    await expect(
      POST(
        new Request(`http://localhost/api/reviews/${review.id}/reply`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ reply: 'Merci !' }),
        }),
        { params: Promise.resolve({ id: review.id }) },
      ),
    ).rejects.toThrow('notification down');

    const row = await prisma.review.findUniqueOrThrow({
      where: { id: review.id },
      select: { reply: true, replyAt: true },
    });
    expect(row).toEqual({ reply: null, replyAt: null });
  });
});
