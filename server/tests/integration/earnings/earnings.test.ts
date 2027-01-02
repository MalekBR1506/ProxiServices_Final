import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET as earningsRoute } from '@/app/api/provider/earnings/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The final price and the earnings against the real test database (npm run test:integration).

beforeEach(resetDb);
afterAll(disconnectDb);

async function setup(name = 'Sami Trabelsi') {
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name });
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
type World = Awaited<ReturnType<typeof setup>>;

let hour = 0;
function job(
  world: World,
  data: { status: 'IN_PROGRESS' | 'COMPLETED'; completedAt?: Date; price?: number | null },
) {
  hour += 1;
  return prisma.booking.create({
    data: {
      clientId: world.client.id,
      providerId: world.profile.id,
      scheduledAt: new Date(Date.now() - hour * 3600 * 1000),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status: data.status,
      startedAt: new Date(),
      completedAt: data.completedAt ?? null,
      finalPriceMillimes: data.price ?? null,
    },
  });
}

const complete = (token: string, id: string, body: object) =>
  statusRoute(
    new Request(`http://localhost/api/bookings/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );

const earnings = (token: string, query = '') =>
  earningsRoute(
    new Request(`http://localhost/api/provider/earnings${query}`, {
      headers: { Authorization: `Bearer ${token}` },
    }),
  );

describe('completing a job with its final price', () => {
  it('stores the price and the date when the price is sent', async () => {
    const world = await setup();
    const { id } = await job(world, { status: 'IN_PROGRESS' });

    const done = await complete(world.providerToken, id, {
      status: 'COMPLETED',
      finalPriceMillimes: 45000,
    });
    expect(done.status).toBe(200);
    expect((await done.json()).booking.finalPriceMillimes).toBe(45000);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(stored).toMatchObject({ status: 'COMPLETED', finalPriceMillimes: 45000 });
    expect(stored.completedAt).toBeInstanceOf(Date);
  });

  it('completes the job with no price when none is sent (the app of today)', async () => {
    const world = await setup();
    const { id } = await job(world, { status: 'IN_PROGRESS' });

    const done = await complete(world.providerToken, id, { status: 'COMPLETED' });

    expect(done.status).toBe(200);
    expect((await done.json()).booking.finalPriceMillimes).toBeNull();
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(stored).toMatchObject({ status: 'COMPLETED', finalPriceMillimes: null });
    expect(stored.completedAt).toBeInstanceOf(Date);
  });

  it('still refuses a price that is not valid', async () => {
    const world = await setup();
    const { id } = await job(world, { status: 'IN_PROGRESS' });

    const bad = await complete(world.providerToken, id, {
      status: 'COMPLETED',
      finalPriceMillimes: 0,
    });

    expect(bad.status).toBe(400);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('IN_PROGRESS');
  });
});

describe('GET /api/provider/earnings', () => {
  it('adds up the completed jobs of the provider only, and leaves the other jobs out', async () => {
    const world = await setup();
    const other = await setup('Autre Prestataire');
    const now = new Date();
    await job(world, { status: 'COMPLETED', completedAt: now, price: 40000 });
    await job(world, { status: 'COMPLETED', completedAt: now, price: 20000 });
    await job(world, { status: 'COMPLETED', completedAt: now, price: null });
    await job(world, { status: 'IN_PROGRESS' });
    await job(other, { status: 'COMPLETED', completedAt: now, price: 99000 });

    const body = await (await earnings(world.providerToken, '?period=day')).json();

    expect(body).toMatchObject({
      period: 'day',
      jobs: 3,
      pricedJobs: 2,
      totalMillimes: 60000,
      averageMillimes: 30000,
    });
    expect(body.months).toHaveLength(6);
    expect(body.months[5]).toMatchObject({ jobs: 3, totalMillimes: 60000 });
  });

  it('keeps an old job out of the day and the month but in "all" and in its month', async () => {
    const world = await setup();
    const old = new Date(Date.now() - 70 * 24 * 3600 * 1000);
    await job(world, { status: 'COMPLETED', completedAt: old, price: 30000 });
    await job(world, { status: 'COMPLETED', completedAt: new Date(), price: 10000 });

    const day = await (await earnings(world.providerToken, '?period=day')).json();
    const all = await (await earnings(world.providerToken, '?period=all')).json();
    const sixMonths = (all.months as { totalMillimes: number }[]).reduce(
      (sum, month) => sum + month.totalMillimes,
      0,
    );

    expect(day.totalMillimes).toBe(10000);
    expect(all).toMatchObject({ period: 'all', from: null, jobs: 2, totalMillimes: 40000 });
    expect(sixMonths).toBe(40000);
  });

  it('is empty, not an error, for a provider with no job', async () => {
    const world = await setup();

    const body = await (await earnings(world.providerToken)).json();

    expect(body).toMatchObject({ jobs: 0, totalMillimes: 0, averageMillimes: null });
  });

  it('is for a provider: a client gets 403, nobody gets 401', async () => {
    const world = await setup();

    expect((await earnings(world.clientToken)).status).toBe(403);
    expect(
      (await earningsRoute(new Request('http://localhost/api/provider/earnings'))).status,
    ).toBe(401);
  });
});
