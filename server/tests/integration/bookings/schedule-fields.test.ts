import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { deleteAccount } from '@/lib/account/delete';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// The schedule fields of a booking (R35) in the real test database (npm run test:integration): the
// migrations created the columns, a booking without them still works, and deleting an account erases
// the reason of a delay but keeps the booking and its minutes.

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function setup() {
  const { user: client } = await createUser({ name: 'Leila Karoui' });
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
  return { client, providerUser, profile };
}

type World = Awaited<ReturnType<typeof setup>>;

function createBooking(world: World, data: Record<string, unknown> = {}) {
  return prisma.booking.create({
    data: {
      clientId: world.client.id,
      providerId: world.profile.id,
      scheduledAt: new Date(Date.now() - 24 * 3_600_000),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite sous l’évier.',
      status: 'COMPLETED',
      ...data,
    },
  });
}

describe('the schedule columns of bookings', () => {
  it('are empty for a booking made without them', async () => {
    const world = await setup();
    const booking = await createBooking(world);

    expect(booking).toMatchObject({
      estimatedDurationMin: null,
      travelTimeMin: null,
      delayMin: null,
      delayReason: null,
      delayAnswer: null,
    });
  });

  it('keep the planning, a delay of 200 characters with accents and each answer', async () => {
    const world = await setup();
    const reason = 'é'.repeat(200);
    for (const delayAnswer of ['ACCEPTED', 'OTHER_TIME', 'CANCELLED'] as const) {
      const booking = await createBooking(world, {
        estimatedDurationMin: 90,
        travelTimeMin: 25,
        delayMin: 20,
        delayReason: reason,
        delayAnswer,
      });
      const stored = await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(stored).toMatchObject({
        estimatedDurationMin: 90,
        travelTimeMin: 25,
        delayMin: 20,
        delayReason: reason,
        delayAnswer,
      });
    }
  });

  it('refuse a reason longer than the column', async () => {
    const world = await setup();
    await expect(
      createBooking(world, { delayMin: 5, delayReason: 'a'.repeat(201) }),
    ).rejects.toThrow();
  });
});

describe('deleting an account', () => {
  it('erases the delay reason of a client, keeps the booking, its minutes and the answer', async () => {
    const world = await setup();
    const mine = await createBooking(world, {
      delayMin: 20,
      delayReason: 'Embouteillage à Ariana',
      delayAnswer: 'ACCEPTED',
    });
    const { user: otherClient } = await createUser({ name: 'Amine Gharbi' });
    const other = await createBooking(world, {
      clientId: otherClient.id,
      delayMin: 10,
      delayReason: 'Pluie',
    });

    expect(await deleteAccount({ id: world.client.id, role: 'CLIENT' }, TEST_PASSWORD)).toEqual({
      kind: 'deleted',
    });

    expect(await prisma.booking.findUniqueOrThrow({ where: { id: mine.id } })).toMatchObject({
      status: 'COMPLETED',
      delayMin: 20,
      delayReason: null,
      delayAnswer: 'ACCEPTED',
    });
    expect((await prisma.booking.findUniqueOrThrow({ where: { id: other.id } })).delayReason).toBe(
      'Pluie',
    );
  });

  it('erases the delay reasons written on the bookings of a provider', async () => {
    const world = await setup();
    const booking = await createBooking(world, { delayMin: 30, delayReason: 'Panne de voiture' });

    expect(
      await deleteAccount({ id: world.providerUser.id, role: 'PROVIDER' }, TEST_PASSWORD),
    ).toEqual({ kind: 'deleted' });

    expect(
      (await prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).delayReason,
    ).toBeNull();
  });
});
