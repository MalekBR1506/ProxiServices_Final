import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The notification settings in the real test database (npm run test:integration).

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

describe('the notification settings of a new user (real database)', () => {
  it('turns everything on except the tips', async () => {
    const { user } = await createUser();

    const saved = await prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: {
        notifyMessages: true,
        notifyBookingUpdates: true,
        notifyReminders: true,
        notifyTips: true,
      },
    });

    expect(saved).toEqual({
      notifyMessages: true,
      notifyBookingUpdates: true,
      notifyReminders: true,
      notifyTips: false,
    });
  });
});
