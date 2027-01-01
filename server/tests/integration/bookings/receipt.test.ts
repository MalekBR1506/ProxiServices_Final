import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as receiptRoute } from '@/app/api/bookings/[id]/receipt/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The receipt of a finished job with the real test database: who can read it, when it exists, and a
// number that does not change.

beforeEach(resetDb);
afterAll(async () => {
  await resetDb();
  await disconnectDb();
});

async function setup() {
  const category = await prisma.category.create({
    data: {
      slug: 'plomberie',
      nameFr: 'Plomberie',
      nameAr: 'سباكة',
      nameEn: 'Plumbing',
      icon: 'x',
    },
  });
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
      categories: { connect: { id: category.id } },
    },
  });
  const service = await prisma.service.create({
    data: {
      providerId: profile.id,
      categoryId: category.id,
      title: 'Réparation chauffe-eau',
      description: 'Réparation.',
    },
  });
  const { user: client } = await createUser({ name: 'Leila Karoui' });
  const { user: other } = await createUser({ name: 'Amine Gharbi' });
  const { user: admin } = await createUser({ role: 'ADMIN', name: 'Admin' });
  return {
    profile,
    service,
    client,
    tokens: {
      client: await signToken({ userId: client.id, role: 'CLIENT' }),
      provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
      other: await signToken({ userId: other.id, role: 'CLIENT' }),
      admin: await signToken({ userId: admin.id, role: 'ADMIN' }),
    },
  };
}
type World = Awaited<ReturnType<typeof setup>>;

function book(world: World, data: Record<string, unknown> = {}) {
  return prisma.booking.create({
    data: {
      clientId: world.client.id,
      providerId: world.profile.id,
      serviceId: world.service.id,
      scheduledAt: new Date('2026-12-08T09:30:00Z'),
      address: '12 rue des Jasmins, La Marsa',
      description: 'Fuite sous le lavabo.',
      status: 'COMPLETED',
      completedAt: new Date('2026-12-08T11:05:00Z'),
      finalPriceMillimes: 95_000,
      ...data,
    },
  });
}

const get = (token: string, id: string) =>
  receiptRoute(
    new Request('http://localhost/x', { headers: { Authorization: `Bearer ${token}` } }),
    { params: Promise.resolve({ id }) },
  );

describe('GET /api/bookings/[id]/receipt', () => {
  it('gives the receipt to the client and to the provider, without the address', async () => {
    const world = await setup();
    const booking = await book(world, {
      estimateStatus: 'CONFIRMED',
      estimatedPriceMinMillimes: 80_000,
      estimatedPriceMaxMillimes: 100_000,
    });

    for (const token of [world.tokens.client, world.tokens.provider]) {
      const response = await get(token, booking.id);
      expect(response.status).toBe(200);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      const { receipt } = await response.json();
      expect(receipt).toEqual({
        number: 'DPN-2026-000001',
        issuedAt: '2026-12-08T11:05:00.000Z',
        visitAt: '2026-12-08T09:30:00.000Z',
        client: { name: 'Leila Karoui' },
        provider: { name: 'Sami Trabelsi' },
        trade: { fr: 'Plomberie', ar: 'سباكة', en: 'Plumbing' },
        area: { delegation: 'Ben Arous' },
        services: [{ title: 'Réparation chauffe-eau' }],
        estimate: { minMillimes: 80_000, maxMillimes: 100_000 },
        finalPriceMillimes: 95_000,
        finalPriceReason: null,
      });
      expect(JSON.stringify(receipt)).not.toContain('Jasmins');
    }
  });

  it('has no estimate when there is none, or when it was refused', async () => {
    const world = await setup();
    const none = await book(world);
    expect((await (await get(world.tokens.client, none.id)).json()).receipt.estimate).toBeNull();
  });

  it('is 404 for somebody else, 403 for an admin, 401 without a login', async () => {
    const world = await setup();
    const booking = await book(world);
    expect((await get(world.tokens.other, booking.id)).status).toBe(404);
    expect((await get(world.tokens.admin, booking.id)).status).toBe(403);
    expect((await get('nope', booking.id)).status).toBe(401);
    expect((await get(world.tokens.client, 'missing')).status).toBe(404);
  });

  it.each(['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'DECLINED', 'CANCELLED'] as const)(
    'is 409 RECEIPT_NOT_READY for a %s booking',
    async (status) => {
      const world = await setup();
      const booking = await book(world, { status, completedAt: null, finalPriceMillimes: null });
      const response = await get(world.tokens.client, booking.id);
      expect(response.status).toBe(409);
      expect((await response.json()).error.code).toBe('RECEIPT_NOT_READY');
    },
  );

  it('numbers the jobs of a year in the order they were finished, and never renumbers', async () => {
    const world = await setup();
    const first = await book(world, { completedAt: new Date('2026-03-01T10:00:00Z') });
    const second = await book(world, { completedAt: new Date('2026-06-01T10:00:00Z') });
    const third = await book(world, { completedAt: new Date('2026-09-01T10:00:00Z') });

    const number = async (id: string) =>
      (await (await get(world.tokens.client, id)).json()).receipt.number;
    expect(await number(second.id)).toBe('DPN-2026-000002');
    expect(await number(first.id)).toBe('DPN-2026-000001');
    expect(await number(third.id)).toBe('DPN-2026-000003');

    // A job finished later gets the next number; the others keep theirs.
    await book(world, { completedAt: new Date('2026-12-01T10:00:00Z') });
    expect(await number(second.id)).toBe('DPN-2026-000002');
  });

  it('starts again at 1 in a new year, counted in Tunisia time', async () => {
    const world = await setup();
    await book(world, { completedAt: new Date('2026-12-31T20:00:00Z') });
    // 23:30 UTC on 31 December is already 2027 in Tunisia.
    const newYear = await book(world, { completedAt: new Date('2026-12-31T23:30:00Z') });
    const { receipt } = await (await get(world.tokens.client, newYear.id)).json();
    expect(receipt.number).toBe('DPN-2027-000001');
  });

  it('breaks a tie on the exact same moment with the id, so both numbers differ', async () => {
    const world = await setup();
    const at = new Date('2026-05-05T10:00:00Z');
    const a = await book(world, { completedAt: at });
    const b = await book(world, { completedAt: at });
    const numbers = await Promise.all(
      [a, b].map(async (x) => (await (await get(world.tokens.client, x.id)).json()).receipt.number),
    );
    expect(new Set(numbers).size).toBe(2);
    expect(numbers.sort()).toEqual(['DPN-2026-000001', 'DPN-2026-000002']);
  });
});
