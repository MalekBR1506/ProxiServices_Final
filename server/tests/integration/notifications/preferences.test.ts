import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET, PATCH } from '@/app/api/me/notification-settings/route';
import { signToken } from '@/lib/auth/session';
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

const settingsRequest = (token: string | null, body?: string) =>
  new Request('http://localhost/api/me/notification-settings', {
    method: body === undefined ? 'GET' : 'PATCH',
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    body,
  });

async function loggedIn() {
  const { user } = await createUser();
  return { user, token: await signToken({ userId: user.id, role: 'CLIENT' }) };
}

describe('/api/me/notification-settings (real database)', () => {
  it('changes only the switches that are sent, of the caller only', async () => {
    const me = await loggedIn();
    const other = await loggedIn();

    const response = await PATCH(settingsRequest(me.token, '{"bookingUpdates":false,"tips":true}'));

    const settings = { messages: true, bookingUpdates: false, reminders: true, tips: true };
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ settings });
    expect(await (await GET(settingsRequest(me.token))).json()).toEqual({ settings });
    expect((await (await GET(settingsRequest(other.token))).json()).settings).toEqual({
      messages: true,
      bookingUpdates: true,
      reminders: true,
      tips: false,
    });
  });

  it.each([
    ['nothing', '{}'],
    ['an unknown setting', '{"warnings":false}'],
    ['a text instead of true or false', '{"messages":"no"}'],
    ['null', '{"messages":null}'],
  ])('refuses %s with 400 and changes nothing', async (_case, body) => {
    const me = await loggedIn();

    const response = await PATCH(settingsRequest(me.token, body));

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    expect((await (await GET(settingsRequest(me.token))).json()).settings.messages).toBe(true);
  });

  it('refuses a visitor without a token', async () => {
    expect((await GET(settingsRequest(null))).status).toBe(401);
    expect((await PATCH(settingsRequest(null, '{"tips":true}'))).status).toBe(401);
  });
});

describe('a booking update that was turned off (real database)', () => {
  it('is not created; accepting is still told', async () => {
    const { user: providerUser } = await createUser({ role: 'PROVIDER' });
    const profile = await prisma.providerProfile.create({
      data: {
        userId: providerUser.id,
        bio: 'Plombier.',
        phone: '+21698765432',
        delegation: 'Ben Arous',
        status: 'APPROVED',
      },
    });
    const me = await loggedIn();
    await PATCH(settingsRequest(me.token, '{"bookingUpdates":false}'));
    const { id } = await prisma.booking.create({
      data: {
        clientId: me.user.id,
        providerId: profile.id,
        scheduledAt: new Date(),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      },
    });
    const token = await signToken({ userId: providerUser.id, role: 'PROVIDER' });
    const change = (status: string) =>
      statusRoute(
        new Request(`http://localhost/api/bookings/${id}/status`, {
          method: 'PATCH',
          headers: { Authorization: `Bearer ${token}` },
          body: JSON.stringify({ status }),
        }),
        { params: Promise.resolve({ id }) },
      );

    for (const status of ['ACCEPTED', 'IN_PROGRESS', 'COMPLETED']) {
      expect((await change(status)).status).toBe(200);
    }

    const told = await prisma.notification.findMany({ where: { userId: me.user.id } });
    expect(told.map(({ type }) => type)).toEqual(['BOOKING_ACCEPTED']);
  });
});
