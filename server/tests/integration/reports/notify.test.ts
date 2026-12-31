import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PATCH } from '@/app/api/admin/reports/[id]/route';
import { GET } from '@/app/api/notifications/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, testBookingNumber } from '../../helpers/db';

// An admin moves a report: its author finds a notification in GET /api/notifications.

beforeEach(resetDb);
afterAll(disconnectDb);

async function world() {
  const { user: admin } = await createUser({ role: 'ADMIN' });
  const { user: client } = await createUser();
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
  const booking = await prisma.booking.create({
    data: {
      number: testBookingNumber(),
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      status: 'COMPLETED',
    },
  });
  const report = await prisma.report.create({
    data: {
      bookingId: booking.id,
      reporterId: client.id,
      reason: 'PRICE',
      description: 'Le prix a doublé.',
    },
  });
  return {
    booking,
    report,
    admin: await signToken({ userId: admin.id, role: 'ADMIN' }),
    client: await signToken({ userId: client.id, role: 'CLIENT' }),
    provider: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const move = (token: string, id: string, status: string) =>
  PATCH(
    new Request(`http://localhost/api/admin/reports/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    }),
    { params: Promise.resolve({ id }) },
  );

async function notifications(token: string) {
  const response = await GET(
    new Request('http://localhost/api/notifications', {
      headers: { Authorization: `Bearer ${token}` },
    }),
  );
  return (await response.json()).items;
}

describe('the notification of a report (real database)', () => {
  it('reaches the author only, once per change that is accepted', async () => {
    const { admin, client, provider, report, booking } = await world();

    expect((await move(admin, report.id, 'IN_REVIEW')).status).toBe(200);
    expect((await move(admin, report.id, 'IN_REVIEW')).status).toBe(409);
    expect((await move(admin, report.id, 'RESOLVED')).status).toBe(200);

    const items = await notifications(client);
    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item).toMatchObject({
        type: 'REPORT_STATUS_CHANGED',
        data: { reportId: report.id, bookingId: booking.id },
      });
    }
    expect(await notifications(provider)).toEqual([]);
  });
});
