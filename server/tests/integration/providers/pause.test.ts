import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as bookingsRoute } from '@/app/api/bookings/route';
import { DELETE as resumeRoute, PUT as pauseRoute } from '@/app/api/provider/pause/route';
import { GET as searchRoute } from '@/app/api/providers/route';
import { signToken } from '@/lib/auth/session';
import { PAUSED_UNTIL_BACK } from '@/lib/providers/pause';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// "Disponible / En pause" against the real test database (npm run test:integration). The unit tests
// of tests/providers/ use fakes; this one checks what a fake can not: the raw
// `SELECT ... pausedUntil ... FOR UPDATE` of the booking, the `lte` filter of the search and the
// 9999-12-31 23:59:59 value going through MariaDB and back.

beforeEach(resetDb);
afterAll(disconnectDb);

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

async function createProvider() {
  const { user } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  // The search lists only the providers with at least one service (lib/search/listed.ts).
  const category = await prisma.category.upsert({
    where: { slug: 'plumbing' },
    update: {},
    create: {
      slug: 'plumbing',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'water',
    },
  });
  await prisma.service.create({
    data: {
      providerId: profile.id,
      categoryId: category.id,
      title: 'Réparation de fuite',
      description: 'Fuites, robinets et chauffe-eau.',
    },
  });
  return { user, profile };
}

async function authHeaders(userId: string, role: 'CLIENT' | 'PROVIDER') {
  const token = await signToken({ userId, role });
  return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
}

async function pause(userId: string, body: object) {
  const response = await pauseRoute(
    new Request('http://localhost/api/provider/pause', {
      method: 'PUT',
      headers: await authHeaders(userId, 'PROVIDER'),
      body: JSON.stringify(body),
    }),
  );
  return { status: response.status, body: await response.json() };
}

async function resume(userId: string) {
  const response = await resumeRoute(
    new Request('http://localhost/api/provider/pause', {
      method: 'DELETE',
      headers: await authHeaders(userId, 'PROVIDER'),
    }),
  );
  return { status: response.status, body: await response.json() };
}

async function searchIds(): Promise<string[]> {
  const response = await searchRoute(new Request('http://localhost/api/providers'));
  const body = (await response.json()) as { items: { id: string }[] };
  return body.items.map((item) => item.id);
}

// A slot the booking rules accept: two days from now at 10:00 in Tunis (09:00 UTC, no summer time).
function validSlot(): string {
  const day = new Date(Date.now() + 2 * DAY);
  day.setUTCHours(9, 0, 0, 0);
  return day.toISOString();
}

async function book(clientId: string, providerId: string) {
  const response = await bookingsRoute(
    new Request('http://localhost/api/bookings', {
      method: 'POST',
      headers: await authHeaders(clientId, 'CLIENT'),
      body: JSON.stringify({
        providerId,
        scheduledAt: validSlot(),
        address: 'Rue de la République, Ben Arous',
        description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      }),
    }),
  );
  return { status: response.status, body: await response.json() };
}

const storedPause = async (profileId: string) =>
  (
    await prisma.providerProfile.findUniqueOrThrow({
      where: { id: profileId },
      select: { pausedUntil: true },
    })
  ).pausedUntil;

describe('provider pause (real database)', () => {
  it('pauses, hides from the search, refuses a booking with 409, then resumes', async () => {
    const { user, profile } = await createProvider();
    const { user: client } = await createUser();
    const until = new Date(Date.now() + 3 * DAY);
    until.setUTCMilliseconds(0);

    const paused = await pause(user.id, { until: until.toISOString() });
    expect(paused.status).toBe(200);
    expect(paused.body.pause).toEqual({ paused: true, until: until.toISOString() });
    expect((await storedPause(profile.id))?.toISOString()).toBe(until.toISOString());

    expect(await searchIds()).not.toContain(profile.id);
    const refused = await book(client.id, profile.id);
    expect(refused.status).toBe(409);
    expect(refused.body.error.code).toBe('PROVIDER_PAUSED');
    expect(await prisma.booking.count()).toBe(0);

    const resumed = await resume(user.id);
    expect(resumed.status).toBe(200);
    expect(resumed.body.pause).toEqual({ paused: false, until: null });
    expect(await storedPause(profile.id)).toBeNull();

    expect(await searchIds()).toContain(profile.id);
    expect((await book(client.id, profile.id)).status).toBe(201);
    expect(await prisma.booking.count()).toBe(1);
  });

  it('keeps "until I come back" (9999-12-31 23:59:59) through the database', async () => {
    const { user, profile } = await createProvider();
    const { user: client } = await createUser();

    const paused = await pause(user.id, {});
    expect(paused.status).toBe(200);
    expect(paused.body.pause).toEqual({ paused: true, until: null });
    expect((await storedPause(profile.id))?.toISOString()).toBe(PAUSED_UNTIL_BACK.toISOString());

    expect(await searchIds()).not.toContain(profile.id);
    expect((await book(client.id, profile.id)).status).toBe(409);
  });

  it('refuses a booking for a pause that ends in 30 minutes: the date is read in UTC', async () => {
    const { profile } = await createProvider();
    const { user: client } = await createUser();
    await prisma.providerProfile.update({
      where: { id: profile.id },
      data: { pausedUntil: new Date(Date.now() + 30 * MINUTE) },
    });

    expect(await searchIds()).not.toContain(profile.id);
    expect((await book(client.id, profile.id)).status).toBe(409);
  });

  it('lists and books a provider whose pause ended a minute ago', async () => {
    const { profile } = await createProvider();
    const { user: client } = await createUser();
    await prisma.providerProfile.update({
      where: { id: profile.id },
      data: { pausedUntil: new Date(Date.now() - MINUTE) },
    });

    expect(await searchIds()).toContain(profile.id);
    expect((await book(client.id, profile.id)).status).toBe(201);
  });
});
