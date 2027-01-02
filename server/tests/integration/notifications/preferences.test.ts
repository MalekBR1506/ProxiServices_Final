import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as loginRoute } from '@/app/api/auth/login/route';
import { POST as messageRoute } from '@/app/api/bookings/[id]/messages/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { POST as bookingRoute } from '@/app/api/bookings/route';
import { GET, PATCH } from '@/app/api/me/notification-settings/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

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
        number: testBookingNumber(),
        clientId: me.user.id,
        providerId: profile.id,
        // In the future: a request whose time has passed expires and can no longer be accepted.
        scheduledAt: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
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
      // A job can only start once its time has come: after the acceptance, the time is now.
      if (status === 'ACCEPTED') {
        await prisma.booking.update({ where: { id }, data: { scheduledAt: new Date() } });
      }
    }

    const told = await prisma.notification.findMany({ where: { userId: me.user.id } });
    expect(told.map(({ type }) => type)).toEqual(['BOOKING_ACCEPTED']);
  });
});

async function provider() {
  const { user } = await createUser({ role: 'PROVIDER' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  return { user, profile, token: await signToken({ userId: user.id, role: 'PROVIDER' }) };
}

const post = (path: string, token: string | null, body: unknown, method = 'POST') =>
  new Request(`http://localhost/api/${path}`, {
    method,
    headers: { ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });

const context = (id: string) => ({ params: Promise.resolve({ id }) });

// 09:00 in Tunis, `days` days from now: a slot the booking route accepts.
function slot(days: number) {
  const date = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  date.setUTCHours(8, 0, 0, 0);
  return date.toISOString();
}

async function book(token: string, providerId: string, days: number): Promise<string> {
  const response = await bookingRoute(
    post('bookings', token, {
      providerId,
      scheduledAt: slot(days),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
    }),
  );
  expect(response.status).toBe(201);
  return (await response.json()).booking.id;
}

async function changeStatus(token: string, id: string, status: string) {
  const response = await statusRoute(
    post(`bookings/${id}/status`, token, { status }, 'PATCH'),
    context(id),
  );
  expect(response.status).toBe(200);
}

const typesFor = async (userId: string) =>
  (await prisma.notification.findMany({ where: { userId } })).map(({ type }) => type).sort();

const ALL_OFF = '{"messages":false,"bookingUpdates":false,"reminders":false,"tips":false}';

describe('messages turned off (real database)', () => {
  it('saves the message without a notification, for that person only', async () => {
    const pro = await provider();
    const me = await loggedIn();
    await PATCH(settingsRequest(me.token, '{"messages":false}'));
    const id = await book(me.token, pro.profile.id, 3);
    await changeStatus(pro.token, id, 'ACCEPTED');
    const write = (token: string, text: string) =>
      messageRoute(post(`bookings/${id}/messages`, token, { text }), context(id));

    expect((await write(pro.token, 'J’arrive.')).status).toBe(201);
    expect((await write(me.token, 'Merci.')).status).toBe(201);

    expect(await prisma.bookingMessage.count({ where: { bookingId: id } })).toBe(2);
    expect(await typesFor(me.user.id)).toEqual(['BOOKING_ACCEPTED']);
    expect(await typesFor(pro.user.id)).toEqual(['BOOKING_REQUESTED', 'MESSAGE_RECEIVED']);
  });
});

describe('every switch turned off (real database)', () => {
  it('still tells about a new request, accept, decline and cancel', async () => {
    const pro = await provider();
    const me = await loggedIn();
    await PATCH(settingsRequest(me.token, ALL_OFF));
    await PATCH(settingsRequest(pro.token, ALL_OFF));

    const accepted = await book(me.token, pro.profile.id, 3);
    const declined = await book(me.token, pro.profile.id, 4);
    await changeStatus(pro.token, accepted, 'ACCEPTED');
    await changeStatus(pro.token, declined, 'DECLINED');
    await changeStatus(me.token, accepted, 'CANCELLED');

    expect(await typesFor(me.user.id)).toEqual(['BOOKING_ACCEPTED', 'BOOKING_DECLINED']);
    expect(await typesFor(pro.user.id)).toEqual([
      'BOOKING_CANCELLED',
      'BOOKING_REQUESTED',
      'BOOKING_REQUESTED',
    ]);
  });
});

describe('logging in again (real database)', () => {
  it('finds the settings as they were saved', async () => {
    const { user, password } = await createUser();
    const login = async () => {
      const response = await loginRoute(post('auth/login', null, { email: user.email, password }));
      return (await response.json()).token as string;
    };
    await PATCH(settingsRequest(await login(), '{"messages":false,"tips":true}'));

    const response = await GET(settingsRequest(await login()));

    expect((await response.json()).settings).toEqual({
      messages: false,
      bookingUpdates: true,
      reminders: true,
      tips: true,
    });
  });
});
