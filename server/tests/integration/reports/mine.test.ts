import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET } from '@/app/api/reports/mine/route';
import { POST } from '@/app/api/reports/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// Reports by both parties and the list of my reports, against the real test database: the ownership
// filter of a provider goes through their profile.

beforeEach(resetDb);
afterAll(disconnectDb);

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
  return { profile, token: await signToken({ userId: user.id, role: 'PROVIDER' }) };
}

async function world() {
  const own = await provider();
  const other = await provider();
  const { user: client } = await createUser();
  const booking = await prisma.booking.create({
    data: {
      number: testBookingNumber(),
      clientId: client.id,
      providerId: own.profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      status: 'COMPLETED',
    },
  });
  return {
    booking,
    client: await signToken({ userId: client.id, role: 'CLIENT' }),
    provider: own.token,
    outsider: other.token,
  };
}

const headers = (token: string) => ({
  Authorization: `Bearer ${token}`,
  'Content-Type': 'application/json',
});

const report = (token: string, bookingId: string, description: string) =>
  POST(
    new Request('http://localhost/api/reports', {
      method: 'POST',
      headers: headers(token),
      body: JSON.stringify({ bookingId, reason: 'PRICE', description }),
    }),
  );

const mine = async (token: string, query = '') =>
  GET(new Request(`http://localhost/api/reports/mine${query}`, { headers: headers(token) }));

describe('GET /api/reports/mine (real database)', () => {
  it('gives each party only their own report, without the admin note', async () => {
    const { booking, client, provider, outsider } = await world();
    expect((await report(client, booking.id, 'Le prix annoncé a changé.')).status).toBe(201);
    expect((await report(provider, booking.id, 'Le client refuse de payer.')).status).toBe(201);
    expect((await report(outsider, booking.id, 'Ce n’est pas ma réservation.')).status).toBe(404);
    await prisma.report.updateMany({ data: { adminNote: 'Note interne.' } });

    const body = await (await mine(provider)).json();
    expect(body).toMatchObject({ page: 1, limit: 20, total: 1 });
    expect(body.items[0].description).toBe('Le client refuse de payer.');
    expect(body.items[0]).not.toHaveProperty('adminNote');
    expect((await (await mine(client)).json()).total).toBe(1);
    expect((await (await mine(outsider)).json()).items).toEqual([]);
  });

  it('pages through the reports, newest first, and refuses a bad page', async () => {
    const { booking, client } = await world();
    await report(client, booking.id, 'Premier signalement.');
    await prisma.report.updateMany({ data: { status: 'RESOLVED', createdAt: new Date(0) } });
    await report(client, booking.id, 'Deuxième signalement.');

    const first = await (await mine(client, '?limit=1')).json();
    expect(first.total).toBe(2);
    expect(first.items[0].description).toBe('Deuxième signalement.');
    const second = await (await mine(client, '?limit=1&page=2')).json();
    expect(second.items[0].description).toBe('Premier signalement.');
    expect((await mine(client, '?page=0')).status).toBe(400);
  });
});
