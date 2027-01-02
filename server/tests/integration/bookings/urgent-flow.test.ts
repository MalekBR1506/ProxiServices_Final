import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as detailRoute } from '@/app/api/bookings/[id]/route';
import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET as listRoute, POST as createRoute } from '@/app/api/bookings/route';
import type { Role } from '@/app/generated/prisma/client';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Urgent requests from the first call to the answer, against the real test database: who can send one,
// what the provider sees and is told, how it is answered, and that a normal booking is not changed by it.
// The pieces are tested one by one in tests/bookings/ and in urgent-flag.test.ts.

// 21 December 2026, 11:00 in Tunisia: the day is open for urgent requests.
const NOW = new Date('2026-12-21T10:00:00.000Z');
// 13:15 in Tunisia, 2 h 15 min later.
const ARRIVAL = '2026-12-21T12:15:00.000Z';

beforeEach(resetDb);
afterEach(() => {
  vi.useRealTimers();
});
afterAll(disconnectDb);

const token = (userId: string, role: Role) => signToken({ userId, role });
const authorized = (value: string) => ({ Authorization: `Bearer ${value}` });

async function provider(name: string) {
  const { user } = await createUser({ role: 'PROVIDER', name });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Artisan.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  return { user, profile, token: await token(user.id, 'PROVIDER') };
}

async function client(name: string) {
  const { user } = await createUser({ name });
  return { user, token: await token(user.id, 'CLIENT') };
}

// Tokens are signed before the clock is pinned.
async function setup() {
  const sami = await provider('Sami Trabelsi');
  const nadia = await provider('Nadia Ben Ali');
  const leila = await client('Leila Karoui');
  const amine = await client('Amine Gharbi');
  const admin = await createUser({ role: 'ADMIN', name: 'Admin' });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  return { sami, nadia, leila, amine, adminToken: await token(admin.user.id, 'ADMIN') };
}

const send = (bearer: string, path: string, method: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...authorized(bearer) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const create = (bearer: string, body: unknown) =>
  createRoute(send(bearer, '/api/bookings', 'POST', body));
const answer = (bearer: string, id: string, body: unknown) =>
  statusRoute(send(bearer, `/api/bookings/${id}/status`, 'PATCH', body), {
    params: Promise.resolve({ id }),
  });
const detail = async (bearer: string, id: string) => {
  const response = await detailRoute(send(bearer, `/api/bookings/${id}`, 'GET'), {
    params: Promise.resolve({ id }),
  });
  expect(response.status).toBe(200);
  return (await response.json()).booking;
};

const text = {
  address: 'Rue de la République, Ben Arous',
  description: 'Coupure de courant, le disjoncteur saute.',
};
const urgent = (providerId: string, extra: Record<string, unknown> = {}) => ({
  providerId,
  urgent: true,
  ...text,
  ...extra,
});
// A chosen slot: 10:00 in Tunisia, two days later.
const SLOT = '2026-12-23T09:00:00.000Z';
const normal = (providerId: string) => ({ providerId, scheduledAt: SLOT, ...text });

describe('an urgent request from the call to the answer (real database)', () => {
  it('is seen by the provider, who is told, accepts with an arrival time, and the client is told', async () => {
    const { sami, leila } = await setup();

    const created = await create(leila.token, urgent(sami.profile.id));
    expect(created.status).toBe(201);
    const { id } = (await created.json()).booking;

    const list = await listRoute(send(sami.token, '/api/bookings', 'GET'));
    const items = (await list.json()).items;
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({ id, urgent: true, status: 'PENDING' });
    expect(items[0].scheduledAt).toBe(NOW.toISOString());

    const toProvider = await prisma.notification.findMany({ where: { userId: sami.user.id } });
    expect(toProvider).toHaveLength(1);
    expect(toProvider[0]).toMatchObject({ type: 'BOOKING_REQUESTED', title: 'Demande urgente' });
    expect(toProvider[0].data).toEqual({ bookingId: id, urgent: true });

    const accepted = await answer(sami.token, id, { status: 'ACCEPTED', arrivalAt: ARRIVAL });
    expect(accepted.status).toBe(200);

    const seenByClient = await detail(leila.token, id);
    expect(seenByClient).toMatchObject({ status: 'ACCEPTED', urgent: true, scheduledAt: ARRIVAL });
    const toClient = await prisma.notification.findMany({ where: { userId: leila.user.id } });
    expect(toClient).toHaveLength(1);
    expect(toClient[0]).toMatchObject({ type: 'BOOKING_ACCEPTED' });
    expect(toClient[0].body).toBe(
      'Sami Trabelsi a accepté votre demande urgente et arrive vers 13:15.',
    );
    expect(toClient[0].data).toEqual({ bookingId: id, urgent: true });
  });

  it('keeps its time when the provider declines it or the client cancels it', async () => {
    const { sami, leila } = await setup();
    const declined = (await (await create(leila.token, urgent(sami.profile.id))).json()).booking;
    const cancelled = (await (await create(leila.token, urgent(sami.profile.id))).json()).booking;

    expect((await answer(sami.token, declined.id, { status: 'DECLINED' })).status).toBe(200);
    expect((await answer(leila.token, cancelled.id, { status: 'CANCELLED' })).status).toBe(200);

    for (const [id, status] of [
      [declined.id, 'DECLINED'],
      [cancelled.id, 'CANCELLED'],
    ]) {
      const stored = await prisma.booking.findUniqueOrThrow({ where: { id } });
      expect(stored.status).toBe(status);
      expect(stored.scheduledAt).toEqual(NOW);
      expect(stored.acceptedAt).toBeNull();
    }
  });

  it('is not answered twice: the second acceptance is a 409 and the arrival time stays', async () => {
    const { sami, leila } = await setup();
    const { id } = (await (await create(leila.token, urgent(sami.profile.id))).json()).booking;
    await answer(sami.token, id, { status: 'ACCEPTED', arrivalAt: ARRIVAL });

    const second = await answer(sami.token, id, {
      status: 'ACCEPTED',
      arrivalAt: '2026-12-21T13:00:00.000Z',
    });

    expect(second.status).toBe(409);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).scheduledAt).toEqual(
      new Date(ARRIVAL),
    );
    expect(await prisma.notification.count({ where: { userId: leila.user.id } })).toBe(1);
  });

  it('can not be answered by another provider, who gets the same 404 as for an unknown booking', async () => {
    const { sami, nadia, leila } = await setup();
    const { id } = (await (await create(leila.token, urgent(sami.profile.id))).json()).booking;

    const response = await answer(nadia.token, id, { status: 'ACCEPTED', arrivalAt: ARRIVAL });

    expect(response.status).toBe(404);
    expect((await prisma.booking.findUniqueOrThrow({ where: { id } })).status).toBe('PENDING');
  });
});

describe('urgent requests and slots (real database)', () => {
  it('holds no slot: two clients can both ask the same provider at the same moment', async () => {
    const { sami, leila, amine } = await setup();

    const first = await create(leila.token, urgent(sami.profile.id));
    const second = await create(amine.token, urgent(sami.profile.id));

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(await prisma.booking.count({ where: { urgent: true } })).toBe(2);
  });

  it('does not change the slot rule of a normal booking', async () => {
    const { sami, leila, amine } = await setup();

    expect((await create(leila.token, normal(sami.profile.id))).status).toBe(201);
    const taken = await create(amine.token, normal(sami.profile.id));

    expect(taken.status).toBe(409);
    expect((await taken.json()).error.code).toBe('SLOT_TAKEN');
  });
});

describe('a normal booking is not changed by the urgent rules (real database)', () => {
  it('is still accepted without an arrival time, and keeps its slot', async () => {
    const { sami, leila } = await setup();
    const { id } = (await (await create(leila.token, normal(sami.profile.id))).json()).booking;

    const response = await answer(sami.token, id, { status: 'ACCEPTED' });

    expect(response.status).toBe(200);
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(stored).toMatchObject({ status: 'ACCEPTED', urgent: false });
    expect(stored.scheduledAt.toISOString()).toBe(SLOT);
  });

  it('refuses an arrival time, and nothing is changed', async () => {
    const { sami, leila } = await setup();
    const { id } = (await (await create(leila.token, normal(sami.profile.id))).json()).booking;

    const response = await answer(sami.token, id, { status: 'ACCEPTED', arrivalAt: ARRIVAL });

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.arrivalAt).toBeDefined();
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(stored.status).toBe('PENDING');
    expect(stored.scheduledAt.toISOString()).toBe(SLOT);
    expect(await prisma.notification.count({ where: { userId: leila.user.id } })).toBe(0);
  });

  it('is not marked urgent and is not sent as such to the provider', async () => {
    const { sami, leila } = await setup();

    await create(leila.token, normal(sami.profile.id));

    const [told] = await prisma.notification.findMany({ where: { userId: sami.user.id } });
    expect(told.title).toBe('Nouvelle demande');
    expect(told.data).toEqual({ bookingId: expect.any(String) });
  });
});

describe('who can send an urgent request (real database)', () => {
  it('is only a client: a provider and an admin get 403, and nothing is saved', async () => {
    const { sami, nadia, adminToken } = await setup();

    for (const bearer of [nadia.token, adminToken]) {
      const response = await create(bearer, urgent(sami.profile.id));
      expect(response.status).toBe(403);
    }
    expect(await prisma.booking.count()).toBe(0);
  });

  it('needs a provider that exists and is approved: 404 otherwise', async () => {
    const { leila } = await setup();
    const pending = await provider('Karim Jlassi');
    await prisma.providerProfile.update({
      where: { id: pending.profile.id },
      data: { status: 'PENDING' },
    });

    expect((await create(leila.token, urgent('unknown-provider'))).status).toBe(404);
    expect((await create(leila.token, urgent(pending.profile.id))).status).toBe(404);
    expect(await prisma.booking.count()).toBe(0);
  });

  it('refuses a service of another provider: 400 on serviceId, and nothing is saved', async () => {
    const { sami, nadia, leila } = await setup();
    const category = await prisma.category.create({
      data: {
        slug: 'plomberie',
        nameFr: 'Plomberie',
        nameAr: 'سباكة',
        nameEn: 'Plumbing',
        icon: 'tool',
      },
    });
    const service = await prisma.service.create({
      data: {
        providerId: nadia.profile.id,
        categoryId: category.id,
        title: 'Dépannage',
        description: 'Dépannage rapide.',
      },
    });

    const response = await create(leila.token, urgent(sami.profile.id, { serviceId: service.id }));

    expect(response.status).toBe(400);
    expect((await response.json()).error.fields.serviceId).toBeDefined();
    expect(await prisma.booking.count()).toBe(0);
  });

  it('is refused outside the open hours, and a normal booking is not', async () => {
    const { sami, leila } = await setup();
    // 21:30 in Tunisia.
    vi.setSystemTime(new Date('2026-12-21T20:30:00.000Z'));

    const night = await create(leila.token, urgent(sami.profile.id));
    const slot = await create(leila.token, normal(sami.profile.id));

    expect(night.status).toBe(400);
    expect((await night.json()).error.code).toBe('OUTSIDE_HOURS');
    expect(slot.status).toBe(201);
  });
});
