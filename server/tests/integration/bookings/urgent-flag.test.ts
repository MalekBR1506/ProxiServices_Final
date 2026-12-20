import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as detailRoute } from '@/app/api/bookings/[id]/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET as listRoute, POST as createRoute } from '@/app/api/bookings/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The urgent flag of a booking against the real test database: it is false unless it was set, and the
// booking routes send it. (Setting it from the request comes with the form, in a later step.)

beforeEach(resetDb);
afterEach(() => {
  vi.useRealTimers();
});
afterAll(disconnectDb);

async function setup() {
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  return {
    profile,
    client,
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const authorized = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('the urgent flag of a booking (real database)', () => {
  it('is false for a booking created without it', async () => {
    const { profile, client, clientToken } = await setup();
    // A valid slot: 10:00 Tunisia time (09:00Z), in 10 days.
    const visit = new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);
    visit.setUTCHours(9, 0, 0, 0);

    const response = await createRoute(
      new Request('http://localhost/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authorized(clientToken) },
        body: JSON.stringify({
          providerId: profile.id,
          scheduledAt: visit.toISOString(),
          address: 'Rue de la République, Ben Arous',
          description: 'Fuite chauffe-eau. Vanne déjà fermée.',
        }),
      }),
    );

    expect(response.status).toBe(201);
    const { booking } = await response.json();
    expect(booking.urgent).toBe(false);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.urgent).toBe(false);
    expect(stored.clientId).toBe(client.id);
  });

  it('is sent as true by the detail and the list, to both parties', async () => {
    const { profile, client, clientToken, providerToken } = await setup();
    const urgent = await prisma.booking.create({
      data: {
        clientId: client.id,
        providerId: profile.id,
        scheduledAt: new Date(Date.now() + 60 * 60 * 1000),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite d’eau, urgent.',
        urgent: true,
      },
    });

    for (const token of [clientToken, providerToken]) {
      const detail = await detailRoute(
        new Request(`http://localhost/api/bookings/${urgent.id}`, { headers: authorized(token) }),
        { params: Promise.resolve({ id: urgent.id }) },
      );
      expect(detail.status).toBe(200);
      expect((await detail.json()).booking.urgent).toBe(true);

      const list = await listRoute(
        new Request('http://localhost/api/bookings', { headers: authorized(token) }),
      );
      expect((await list.json()).items.map((item: { urgent: boolean }) => item.urgent)).toEqual([
        true,
      ]);
    }
  });
});

describe('an urgent request (real database)', () => {
  const urgentBody = (providerId: string) => ({
    providerId,
    urgent: true,
    address: 'Rue de la République, Ben Arous',
    description: 'Coupure de courant, le disjoncteur saute.',
  });
  const send = (token: string, body: unknown) =>
    createRoute(
      new Request('http://localhost/api/bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...authorized(token) },
        body: JSON.stringify(body),
      }),
    );

  it('is saved as urgent, for now, with the provider told, and holds no slot', async () => {
    const { profile, clientToken, providerToken } = await setup();
    // 21 December 2026, 11:00 in Tunisia.
    const now = new Date('2026-12-21T10:00:00.000Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);

    const first = await send(clientToken, urgentBody(profile.id));
    const second = await send(clientToken, urgentBody(profile.id));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const { booking } = await first.json();
    expect(booking).toMatchObject({ urgent: true, status: 'PENDING' });
    expect(booking.scheduledAt).toBe(now.toISOString());
    expect(await prisma.booking.count({ where: { urgent: true } })).toBe(2);
    const seen = await listRoute(
      new Request('http://localhost/api/bookings', { headers: authorized(providerToken) }),
    );
    expect((await seen.json()).items).toHaveLength(2);
    expect(await prisma.notification.count({ where: { type: 'BOOKING_REQUESTED' } })).toBe(2);
  });

  it('is refused at night, and nothing is saved', async () => {
    const { profile, clientToken } = await setup();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-21T22:30:00.000Z'));

    const response = await send(clientToken, urgentBody(profile.id));

    expect(response.status).toBe(400);
    expect((await response.json()).error.code).toBe('OUTSIDE_HOURS');
    expect(await prisma.booking.count()).toBe(0);
  });
});

describe('answering an urgent request (real database)', () => {
  async function urgentRequest() {
    const world = await setup();
    const now = new Date('2026-12-21T10:00:00.000Z');
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    const booking = await prisma.booking.create({
      data: {
        clientId: world.client.id,
        providerId: world.profile.id,
        scheduledAt: now,
        address: 'Rue de la République, Ben Arous',
        description: 'Coupure de courant, le disjoncteur saute.',
        urgent: true,
      },
    });
    return { ...world, booking, now };
  }
  const answer = (token: string, id: string, body: unknown) =>
    statusRoute(
      new Request(`http://localhost/api/bookings/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...authorized(token) },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id }) },
    );

  it('saves the arrival time as the time of the booking, and tells the client', async () => {
    const { booking, providerToken, client } = await urgentRequest();
    // 13:15 in Tunisia.
    const arrivalAt = '2026-12-21T12:15:00.000Z';

    const response = await answer(providerToken, booking.id, { status: 'ACCEPTED', arrivalAt });

    expect(response.status).toBe(200);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.status).toBe('ACCEPTED');
    expect(stored.scheduledAt.toISOString()).toBe(arrivalAt);
    const told = await prisma.notification.findMany({ where: { userId: client.id } });
    expect(told).toHaveLength(1);
    expect(told[0].body).toContain('arrive vers 13:15');
  });

  it('refuses an acceptance without an arrival time, and changes nothing', async () => {
    const { booking, providerToken, now } = await urgentRequest();

    const response = await answer(providerToken, booking.id, { status: 'ACCEPTED' });

    expect(response.status).toBe(400);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
    expect(stored.status).toBe('PENDING');
    expect(stored.scheduledAt).toEqual(now);
    expect(await prisma.notification.count()).toBe(0);
  });
});
