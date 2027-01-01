import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST } from '@/app/api/provider/trade-requests/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';
import { MAX_PENDING_TRADE_REQUESTS } from '@/lib/providers/trade-request';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The rules of the trade requests against the real test database: they rest on the lock of the
// provider row, which a fake can not show.

beforeEach(resetDb);
afterAll(disconnectDb);

async function world() {
  const { user } = await createUser({ role: 'PROVIDER' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Pisciniste.',
      phone: '+21698765432',
      delegation: 'Ariana',
      status: 'APPROVED',
    },
  });
  const token = await signToken({ userId: user.id, role: 'PROVIDER' });
  const ask = (text: string) =>
    POST(
      new Request('http://localhost/api/provider/trade-requests', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      }),
    );
  return { profile, ask };
}

describe('POST /api/provider/trade-requests (real database)', () => {
  it('creates only one request when the same text arrives several times at the same moment', async () => {
    const { profile, ask } = await world();

    const statuses = (
      await Promise.all([ask('Pisciniste'), ask('pisciniste'), ask(' PISCINISTE ')])
    )
      .map((response) => response.status)
      .sort();

    expect(statuses).toEqual([201, 409, 409]);
    expect(await prisma.tradeRequest.count({ where: { providerId: profile.id } })).toBe(1);
  });

  it('never goes over the limit of pending requests, even with requests at the same moment', async () => {
    const { profile, ask } = await world();
    const texts = [
      'Pisciniste',
      'Vitrier',
      'Tapissier',
      'Ramoneur',
      'Paysagiste',
      'Apiculteur',
      'Luthier',
    ];

    const statuses = (await Promise.all(texts.map((text) => ask(text)))).map((r) => r.status);

    expect(statuses.filter((status) => status === 201)).toHaveLength(MAX_PENDING_TRADE_REQUESTS);
    expect(statuses.filter((status) => status === 409)).toHaveLength(
      texts.length - MAX_PENDING_TRADE_REQUESTS,
    );
    expect(
      await prisma.tradeRequest.count({ where: { providerId: profile.id, status: 'PENDING' } }),
    ).toBe(MAX_PENDING_TRADE_REQUESTS);
  });

  it('allows a new request once a pending one is refused', async () => {
    const { profile, ask } = await world();
    for (const text of ['Pisciniste', 'Vitrier', 'Tapissier', 'Ramoneur', 'Paysagiste']) {
      expect((await ask(text)).status, text).toBe(201);
    }
    expect((await ask('Apiculteur')).status).toBe(409);

    await prisma.tradeRequest.updateMany({
      where: { providerId: profile.id, text: 'Vitrier' },
      data: { status: 'REFUSED', decidedAt: new Date() },
    });

    expect((await ask('Apiculteur')).status).toBe(201);
  });
});
