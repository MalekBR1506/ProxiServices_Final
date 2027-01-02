import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PATCH as estimateRoute } from '@/app/api/bookings/[id]/estimate/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The estimated price of a booking (M35) with the real test database: the provider gives it when they
// accept, the client confirms or refuses it, the job starts only after a confirmation, and a final
// price far above it needs a reason.

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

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
  const { user: otherClient } = await createUser({ name: 'Amine Gharbi' });
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      // Today, so that the job can be started once the estimate is confirmed.
      scheduledAt: new Date(),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau. Vanne déjà fermée.',
      status: 'PENDING',
    },
  });
  return {
    booking,
    providerUser,
    client,
    tokens: {
      provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
      client: await signToken({ userId: client.id, role: 'CLIENT' }),
      otherClient: await signToken({ userId: otherClient.id, role: 'CLIENT' }),
    },
  };
}

type World = Awaited<ReturnType<typeof setup>>;

const headers = (token: string) => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${token}`,
});

const status = (world: World, body: unknown) =>
  statusRoute(
    new Request('http://localhost/x', {
      method: 'PATCH',
      headers: headers(world.tokens.provider),
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: world.booking.id }) },
  );

const decide = (world: World, token: string, body: unknown) =>
  estimateRoute(
    new Request('http://localhost/x', {
      method: 'PATCH',
      headers: headers(token),
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: world.booking.id }) },
  );

const accept = (world: World, estimate: unknown = { minMillimes: 80_000, maxMillimes: 100_000 }) =>
  status(world, { status: 'ACCEPTED', estimate });

const saved = (world: World) =>
  prisma.booking.findUniqueOrThrow({ where: { id: world.booking.id } });

describe('accepting with an estimate', () => {
  it('is optional: without an estimate the booking is accepted as before, with nothing to confirm', async () => {
    const world = await setup();

    const response = await status(world, { status: 'ACCEPTED' });

    expect(response.status).toBe(200);
    expect((await response.json()).booking.estimate).toBeNull();
    const row = await saved(world);
    expect(row).toMatchObject({ status: 'ACCEPTED', estimateStatus: null });
    expect(row.acceptedAt).toBeInstanceOf(Date);
    const told = await prisma.notification.findMany({ where: { userId: world.client.id } });
    expect(told.map((item) => item.type)).toEqual(['BOOKING_ACCEPTED']);
    expect(told[0]!.body).not.toContain('Confirmez');
  });

  it('saves the estimate as PENDING, and tells the client to confirm it', async () => {
    const world = await setup();

    const response = await accept(world, {
      minMillimes: 80_000,
      maxMillimes: 100_000,
      note: 'Hors pièces',
    });

    expect(response.status).toBe(200);
    expect((await response.json()).booking.estimate).toEqual({
      minMillimes: 80_000,
      maxMillimes: 100_000,
      status: 'PENDING',
      note: 'Hors pièces',
      decidedAt: null,
    });
    expect(await saved(world)).toMatchObject({
      status: 'ACCEPTED',
      estimatedPriceMinMillimes: 80_000,
      estimatedPriceMaxMillimes: 100_000,
      estimateNote: 'Hors pièces',
      estimateStatus: 'PENDING',
      estimateDecidedAt: null,
    });
    const told = await prisma.notification.findMany({ where: { userId: world.client.id } });
    expect(told.map((item) => item.type)).toEqual(['BOOKING_ACCEPTED']);
    expect(told[0]!.body).toContain('Confirmez');
  });

  it('keeps one price as a price without a top', async () => {
    const world = await setup();
    await accept(world, { minMillimes: 50_000 });
    expect(await saved(world)).toMatchObject({
      estimatedPriceMinMillimes: 50_000,
      estimatedPriceMaxMillimes: null,
    });
  });

  it.each([
    [{ minMillimes: 0 }],
    [{ minMillimes: 100_000_001 }],
    [{ minMillimes: 90_000, maxMillimes: 80_000 }],
    [{ minMillimes: 80_000, note: 'x'.repeat(201) }],
  ])('refuses a bad estimate %j: 400, nothing changes', async (estimate) => {
    const world = await setup();
    expect((await accept(world, estimate)).status).toBe(400);
    expect(await saved(world)).toMatchObject({ status: 'PENDING', estimateStatus: null });
  });

  it('refuses an estimate with another status', async () => {
    const world = await setup();
    const response = await status(world, { status: 'DECLINED', estimate: { minMillimes: 1 } });
    expect(response.status).toBe(400);
  });
});

describe('the job waits for the client', () => {
  it('does not start before the client confirms: 409 ESTIMATE_NOT_CONFIRMED', async () => {
    const world = await setup();
    await accept(world);

    const response = await status(world, { status: 'IN_PROGRESS' });

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('ESTIMATE_NOT_CONFIRMED');
    expect((await saved(world)).status).toBe('ACCEPTED');
  });

  it('starts once the client has confirmed', async () => {
    const world = await setup();
    await accept(world);

    const confirmed = await decide(world, world.tokens.client, { decision: 'CONFIRMED' });

    expect(confirmed.status).toBe(200);
    const body = (await confirmed.json()).booking;
    expect(body.status).toBe('ACCEPTED');
    expect(body.estimate.status).toBe('CONFIRMED');
    expect(body.estimate.decidedAt).not.toBeNull();
    expect((await status(world, { status: 'IN_PROGRESS' })).status).toBe(200);
  });

  it('starts a booking accepted before the estimates existed (no estimate at all)', async () => {
    const world = await setup();
    await prisma.booking.update({ where: { id: world.booking.id }, data: { status: 'ACCEPTED' } });
    expect((await status(world, { status: 'IN_PROGRESS' })).status).toBe(200);
  });
});

describe('the client refuses the estimate', () => {
  it('cancels the booking with the reason, and tells the provider', async () => {
    const world = await setup();
    await accept(world);

    const response = await decide(world, world.tokens.client, { decision: 'REFUSED' });

    expect(response.status).toBe(200);
    const body = (await response.json()).booking;
    expect(body).toMatchObject({ status: 'CANCELLED', cancelReason: 'ESTIMATE_REFUSED' });
    expect(body.estimate.status).toBe('REFUSED');
    expect(await saved(world)).toMatchObject({ status: 'CANCELLED', estimateStatus: 'REFUSED' });
    const told = await prisma.notification.findMany({ where: { userId: world.providerUser.id } });
    expect(told.map((item) => [item.type, item.data])).toEqual([
      ['BOOKING_CANCELLED', { bookingId: world.booking.id, reason: 'ESTIMATE_REFUSED' }],
    ]);
  });

  it('frees nothing to start: a cancelled booking can not start', async () => {
    const world = await setup();
    await accept(world);
    await decide(world, world.tokens.client, { decision: 'REFUSED' });
    expect((await status(world, { status: 'IN_PROGRESS' })).status).toBe(409);
  });
});

describe('who can answer, and when', () => {
  it('is for the client of the booking only', async () => {
    const world = await setup();
    await accept(world);

    expect((await decide(world, world.tokens.provider, { decision: 'CONFIRMED' })).status).toBe(
      403,
    );
    expect((await decide(world, world.tokens.otherClient, { decision: 'CONFIRMED' })).status).toBe(
      404,
    );
    expect((await saved(world)).estimateStatus).toBe('PENDING');
  });

  it('answers once: a second answer is 409 ESTIMATE_NOT_PENDING', async () => {
    const world = await setup();
    await accept(world);
    await decide(world, world.tokens.client, { decision: 'CONFIRMED' });

    const again = await decide(world, world.tokens.client, { decision: 'REFUSED' });

    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('ESTIMATE_NOT_PENDING');
    expect(await saved(world)).toMatchObject({ status: 'ACCEPTED', estimateStatus: 'CONFIRMED' });
  });

  it('has nothing to answer before the provider accepts, or after the client cancelled', async () => {
    const world = await setup();
    expect((await decide(world, world.tokens.client, { decision: 'CONFIRMED' })).status).toBe(409);

    await accept(world);
    await prisma.booking.update({ where: { id: world.booking.id }, data: { status: 'CANCELLED' } });
    expect((await decide(world, world.tokens.client, { decision: 'CONFIRMED' })).status).toBe(409);
  });

  it('refuses a bad decision with 400', async () => {
    const world = await setup();
    await accept(world);
    expect((await decide(world, world.tokens.client, { decision: 'MAYBE' })).status).toBe(400);
  });
});

describe('the final price against the estimate', () => {
  async function inProgress(estimate: unknown) {
    const world = await setup();
    await accept(world, estimate);
    await decide(world, world.tokens.client, { decision: 'CONFIRMED' });
    await status(world, { status: 'IN_PROGRESS' });
    return world;
  }

  it('needs a reason above 20 % over the top of the estimate: 400, nothing changes', async () => {
    const world = await inProgress({ minMillimes: 80_000, maxMillimes: 100_000 });

    const response = await status(world, { status: 'COMPLETED', finalPriceMillimes: 120_001 });

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.finalPriceReason).toBeDefined();
    expect((await saved(world)).status).toBe('IN_PROGRESS');
  });

  it('completes with the reason, and keeps it', async () => {
    const world = await inProgress({ minMillimes: 80_000, maxMillimes: 100_000 });

    const response = await status(world, {
      status: 'COMPLETED',
      finalPriceMillimes: 150_000,
      finalPriceReason: 'Il a fallu changer le ballon.',
    });

    expect(response.status).toBe(200);
    const body = (await response.json()).booking;
    expect(body.finalPriceReason).toBe('Il a fallu changer le ballon.');
    expect(body.finalPriceMillimes).toBe(150_000);
  });

  it('needs no reason at exactly 20 % over', async () => {
    const world = await inProgress({ minMillimes: 80_000, maxMillimes: 100_000 });
    const response = await status(world, { status: 'COMPLETED', finalPriceMillimes: 120_000 });
    expect(response.status).toBe(200);
    expect((await response.json()).booking.finalPriceReason).toBeNull();
  });

  it('counts from the price when the estimate is one price', async () => {
    const world = await inProgress({ minMillimes: 50_000 });
    expect((await status(world, { status: 'COMPLETED', finalPriceMillimes: 60_001 })).status).toBe(
      400,
    );
    expect((await status(world, { status: 'COMPLETED', finalPriceMillimes: 60_000 })).status).toBe(
      200,
    );
  });

  it('needs no reason without an estimate', async () => {
    const world = await setup();
    await prisma.booking.update({
      where: { id: world.booking.id },
      data: { status: 'IN_PROGRESS' },
    });
    expect(
      (await status(world, { status: 'COMPLETED', finalPriceMillimes: 9_000_000 })).status,
    ).toBe(200);
  });
});
