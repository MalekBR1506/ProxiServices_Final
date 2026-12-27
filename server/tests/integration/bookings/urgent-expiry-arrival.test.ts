import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH as statusRoute } from '@/app/api/bookings/[id]/status/route';
import { GET as listRoute, POST as createRoute } from '@/app/api/bookings/route';
import type { Role } from '@/app/generated/prisma/client';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// Urgent requests together with the other two rules of the lifecycle, against the real test database:
// the expiry of a request that nobody answers (an urgent one lives 30 minutes, not 0) and the arrival
// time that a provider gives when accepting (it must be a free slot).

// 21 December 2026, 11:00 in Tunisia.
const NOW = new Date('2026-12-21T10:00:00.000Z');
const at = (iso: string) => new Date(iso);

beforeEach(resetDb);
afterEach(() => {
  vi.useRealTimers();
});
afterAll(disconnectDb);

const token = (userId: string, role: Role) => signToken({ userId, role });

async function setup() {
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Trabelsi' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Artisan.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: clientUser } = await createUser({ name: 'Leila Karoui' });
  const tokens = {
    provider: await token(providerUser.id, 'PROVIDER'),
    client: await token(clientUser.id, 'CLIENT'),
  };
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  return { profile, clientId: clientUser.id, tokens };
}

const send = (bearer: string, path: string, method: string, body?: unknown) =>
  new Request(`http://localhost${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${bearer}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const create = (bearer: string, body: unknown) =>
  createRoute(send(bearer, '/api/bookings', 'POST', body));
const answer = (bearer: string, id: string, body: unknown) =>
  statusRoute(send(bearer, `/api/bookings/${id}/status`, 'PATCH', body), {
    params: Promise.resolve({ id }),
  });
const statusOf = async (id: string) =>
  (await prisma.booking.findUniqueOrThrow({ where: { id } })).status;

const text = { address: 'Rue de la République, Ben Arous', description: 'Coupure de courant.' };
const urgent = (providerId: string) => ({ providerId, urgent: true, ...text });

describe('an urgent request and the expiry (real database)', () => {
  it('stays open right after it is sent, and when the provider reads it 29 minutes later', async () => {
    const { profile, tokens } = await setup();
    const { id } = (await (await create(tokens.client, urgent(profile.id))).json()).booking;

    const list = await listRoute(send(tokens.provider, '/api/bookings', 'GET'));
    expect((await list.json()).items[0]).toMatchObject({ id, status: 'PENDING' });

    vi.setSystemTime(new Date(NOW.getTime() + 29 * 60_000));
    const later = await listRoute(send(tokens.provider, '/api/bookings', 'GET'));
    expect((await later.json()).items[0]).toMatchObject({ id, status: 'PENDING' });
    expect(await statusOf(id)).toBe('PENDING');
  });

  it('expires 30 minutes after it was sent, tells the client and can not be accepted', async () => {
    const { profile, clientId, tokens } = await setup();
    const { id } = (await (await create(tokens.client, urgent(profile.id))).json()).booking;

    vi.setSystemTime(new Date(NOW.getTime() + 30 * 60_000));
    const accepted = await answer(tokens.provider, id, {
      status: 'ACCEPTED',
      arrivalAt: new Date(NOW.getTime() + 2 * 3_600_000).toISOString(),
    });

    expect(accepted.status).toBe(409);
    expect((await accepted.json()).error.code).toBe('REQUEST_EXPIRED');
    expect(await statusOf(id)).toBe('EXPIRED');
    const told = await prisma.notification.findMany({ where: { userId: clientId } });
    expect(told.map((item) => item.type)).toEqual(['BOOKING_EXPIRED']);
  });

  it('does not change the 24 hours of a normal request', async () => {
    const { profile, tokens } = await setup();
    const normal = await create(tokens.client, {
      providerId: profile.id,
      scheduledAt: '2026-12-25T09:00:00.000Z',
      ...text,
    });
    const { id } = (await normal.json()).booking;

    vi.setSystemTime(new Date(NOW.getTime() + 23 * 3_600_000));
    await listRoute(send(tokens.provider, '/api/bookings', 'GET'));
    expect(await statusOf(id)).toBe('PENDING');

    vi.setSystemTime(new Date(NOW.getTime() + 24 * 3_600_000));
    await listRoute(send(tokens.provider, '/api/bookings', 'GET'));
    expect(await statusOf(id)).toBe('EXPIRED');
  });
});

describe('accepting an urgent request: the arrival time must be free (real database)', () => {
  // 13:00 and 13:30 in Tunisia.
  const SLOT_START = '2026-12-21T12:00:00.000Z';

  async function accepted(providerId: string, clientId: string, scheduledAt: string) {
    return prisma.booking.create({
      data: { providerId, clientId, scheduledAt: at(scheduledAt), status: 'ACCEPTED', ...text },
    });
  }

  it('answers 409 SLOT_TAKEN when the provider already has an accepted booking at that time', async () => {
    const { profile, clientId, tokens } = await setup();
    await accepted(profile.id, clientId, SLOT_START);
    const { id } = (await (await create(tokens.client, urgent(profile.id))).json()).booking;

    const response = await answer(tokens.provider, id, {
      status: 'ACCEPTED',
      arrivalAt: '2026-12-21T12:10:00.000Z',
    });

    expect(response.status).toBe(409);
    expect((await response.json()).error.code).toBe('SLOT_TAKEN');
    const stored = await prisma.booking.findUniqueOrThrow({ where: { id } });
    expect(stored.status).toBe('PENDING');
    expect(stored.scheduledAt).toEqual(NOW);
    expect(await prisma.notification.count({ where: { type: 'BOOKING_ACCEPTED' } })).toBe(0);
  });

  it('accepts the next slot, and a time next to a booking, but not the same 30 minutes', async () => {
    const { profile, clientId, tokens } = await setup();
    await accepted(profile.id, clientId, SLOT_START);

    const next = (await (await create(tokens.client, urgent(profile.id))).json()).booking.id;
    const ok = await answer(tokens.provider, next, {
      status: 'ACCEPTED',
      arrivalAt: '2026-12-21T12:30:00.000Z',
    });
    expect(ok.status).toBe(200);

    const same = (await (await create(tokens.client, urgent(profile.id))).json()).booking.id;
    const refused = await answer(tokens.provider, same, {
      status: 'ACCEPTED',
      arrivalAt: '2026-12-21T12:59:00.000Z',
    });
    expect(refused.status).toBe(409);
    expect(await statusOf(same)).toBe('PENDING');
  });

  it('refuses the second of two urgent requests accepted for the same arrival time', async () => {
    const { profile, tokens } = await setup();
    const first = (await (await create(tokens.client, urgent(profile.id))).json()).booking.id;
    const second = (await (await create(tokens.client, urgent(profile.id))).json()).booking.id;
    const arrivalAt = '2026-12-21T12:15:00.000Z';

    expect((await answer(tokens.provider, first, { status: 'ACCEPTED', arrivalAt })).status).toBe(
      200,
    );
    const refused = await answer(tokens.provider, second, { status: 'ACCEPTED', arrivalAt });

    expect(refused.status).toBe(409);
    expect((await refused.json()).error.code).toBe('SLOT_TAKEN');
  });

  it('is not blocked by a request that is still waiting, or by a cancelled or declined booking', async () => {
    const { profile, clientId, tokens } = await setup();
    // A waiting urgent request has no slot (its time is the moment it was sent, 11:00 here).
    await create(tokens.client, urgent(profile.id));
    for (const status of ['CANCELLED', 'DECLINED'] as const) {
      await prisma.booking.create({
        data: {
          providerId: profile.id,
          clientId,
          scheduledAt: at(SLOT_START),
          status,
          ...text,
        },
      });
    }
    const { id } = (await (await create(tokens.client, urgent(profile.id))).json()).booking;

    const response = await answer(tokens.provider, id, {
      status: 'ACCEPTED',
      arrivalAt: '2026-12-21T12:05:00.000Z',
    });

    expect(response.status).toBe(200);
  });
});
