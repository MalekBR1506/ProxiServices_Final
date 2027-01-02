import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST } from '@/app/api/reports/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The one-open-report rule against the real test database: it rests on the lock of the booking row,
// which a fake can not show.

beforeEach(resetDb);
afterAll(disconnectDb);

async function world() {
  const { user: providerUser } = await createUser({ role: 'PROVIDER' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
    },
  });
  const { user: client } = await createUser();
  const provider = providerUser.id;
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      status: 'ACCEPTED',
    },
  });
  const token = await signToken({ userId: client.id, role: 'CLIENT' });
  const report = () =>
    POST(
      new Request('http://localhost/api/reports', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bookingId: booking.id,
          reason: 'BEHAVIOUR',
          description: 'الحرفي ما جاش في الوقت المحدد',
        }),
      }),
    );
  return { report, client: client.id, provider };
}

describe('POST /api/reports (real database)', () => {
  it('creates only one report when several requests arrive at the same moment', async () => {
    const { report } = await world();

    const statuses = (await Promise.all([report(), report(), report()])).map((r) => r.status);

    expect(statuses.sort()).toEqual([201, 409, 409]);
    expect(await prisma.report.count()).toBe(1);
  });

  it('tells the reported person, in the same transaction, and only once', async () => {
    const { report, client, provider } = await world();

    await Promise.all([report(), report()]);

    const told = await prisma.notification.findMany({ where: { type: 'REPORT_RECEIVED' } });
    expect(told.map((notification) => notification.userId)).toEqual([provider]);
    expect(told.some((notification) => notification.userId === client)).toBe(false);
  });

  it('allows a new report once the first one is closed', async () => {
    const { report } = await world();
    await report();
    await prisma.report.updateMany({ data: { status: 'REJECTED' } });

    expect((await report()).status).toBe(201);
    expect(await prisma.report.count()).toBe(2);
  });
});
