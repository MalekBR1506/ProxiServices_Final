import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as evidenceRoute } from '@/app/api/admin/bookings/[id]/evidence/route';
import { POST as warnRoute } from '@/app/api/admin/users/[id]/warnings/route';
import { confirmationGiven, mustConfirmBooking } from '@/lib/admin/booking-confirmation';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The evidence of a booking for the admin (docs/api-contract.md, "Booking evidence") against the real
// test database, and the confirmation of each booking of a client.

beforeEach(resetDb);
afterAll(disconnectDb);

async function world() {
  const { user: admin } = await createUser({ role: 'ADMIN' });
  const { user: providerUser } = await createUser({ role: 'PROVIDER', name: 'Sami Plombier' });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: providerUser.id,
      bio: 'Plombier.',
      phone: '+21698765432',
      delegation: 'Ben Arous',
      status: 'APPROVED',
      ratingAvg: 4.5,
      ratingCount: 8,
    },
  });
  const { user: client } = await createUser({ name: 'Leila Cliente' });
  const booking = await prisma.booking.create({
    data: {
      clientId: client.id,
      providerId: profile.id,
      scheduledAt: new Date('2027-01-05T09:00:00.000Z'),
      address: 'Rue de la République, Ben Arous',
      description: 'Fuite chauffe-eau.',
      status: 'ACCEPTED',
      // Fixed dates: the timeline is sorted, so a createdAt of "now" would move with the calendar.
      createdAt: new Date('2027-01-01T10:00:00.000Z'),
      acceptedAt: new Date('2027-01-02T10:00:00.000Z'),
    },
  });
  return {
    admin,
    providerUser,
    profile,
    client,
    booking,
    adminToken: await signToken({ userId: admin.id, role: 'ADMIN' }),
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const evidence = (token: string | undefined, id: string, reportId?: string) =>
  evidenceRoute(
    new Request(
      `http://localhost/api/admin/bookings/${id}/evidence${reportId ? `?reportId=${reportId}` : ''}`,
      {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
    ),
    { params: Promise.resolve({ id }) },
  );

async function reportOf(w: Awaited<ReturnType<typeof world>>) {
  return prisma.report.create({
    data: {
      reporterId: w.client.id,
      bookingId: w.booking.id,
      reason: 'NO_SHOW',
      description: 'Il ne est pas venu.',
    },
  });
}

describe('GET /api/admin/bookings/{id}/evidence', () => {
  it('is for admins only, and 404 for a booking that does not exist', async () => {
    const w = await world();
    const report = await reportOf(w);
    expect((await evidence(undefined, w.booking.id, report.id)).status).toBe(401);
    expect((await evidence(w.clientToken, w.booking.id, report.id)).status).toBe(403);
    expect((await evidence(w.providerToken, w.booking.id, report.id)).status).toBe(403);
    const missing = await evidence(w.adminToken, 'nope', report.id);
    expect(missing.status).toBe(404);
    expect(missing.headers.get('cache-control')).toBe('no-store');
    expect((await evidence(w.adminToken, w.booking.id, report.id)).status).toBe(200);
  });

  it('gives the timeline, the chat in order, who sent each message, and the reports', async () => {
    const w = await world();
    await prisma.bookingMessage.create({
      data: {
        bookingId: w.booking.id,
        senderId: w.client.id,
        text: 'Vous êtes où ?',
        createdAt: new Date('2027-01-05T09:10:00.000Z'),
      },
    });
    await prisma.bookingMessage.create({
      data: {
        bookingId: w.booking.id,
        senderId: w.providerUser.id,
        text: 'J’arrive.',
        createdAt: new Date('2027-01-05T09:12:00.000Z'),
      },
    });
    const report = await prisma.report.create({
      data: {
        reporterId: w.client.id,
        bookingId: w.booking.id,
        reason: 'NO_SHOW',
        description: 'Il ne est pas venu.',
      },
    });

    const body = await (await evidence(w.adminToken, w.booking.id, report.id)).json();
    const e = body.evidence;

    expect(e.booking).toMatchObject({ id: w.booking.id, status: 'ACCEPTED', service: null });
    expect(e.client).toEqual({ userId: w.client.id, name: 'Leila Cliente' });
    expect(e.provider).toEqual({
      userId: w.providerUser.id,
      profileId: w.profile.id,
      name: 'Sami Plombier',
    });
    expect(e.timeline.map((x: { status: string; by: string }) => [x.status, x.by])).toEqual([
      ['PENDING', 'CLIENT'],
      ['ACCEPTED', 'PROVIDER'],
    ]);
    expect(e.messages.map((m: { sender: string; text: string }) => [m.sender, m.text])).toEqual([
      ['CLIENT', 'Vous êtes où ?'],
      ['PROVIDER', 'J’arrive.'],
    ]);
    expect(e.messagesTruncated).toBe(false);
    expect(e.reports).toEqual([
      expect.objectContaining({
        id: report.id,
        reason: 'NO_SHOW',
        status: 'OPEN',
        filedBy: 'CLIENT',
      }),
    ]);
    expect(JSON.stringify(body)).not.toContain('passwordHash');
    expect(JSON.stringify(body)).not.toContain(w.client.email);
  });

  it('has the fields of unmerged pull requests as null', async () => {
    const w = await world();
    const report = await reportOf(w);
    const { evidence: e } = await (await evidence(w.adminToken, w.booking.id, report.id)).json();
    expect(e.estimate).toBeNull();
    expect(e.finalPrice).toBeNull();
    expect(e.enRouteAt).toBeNull();
    expect(e.arrivedAt).toBeNull();
    expect(e.photos).toBeNull();
  });

  it('gives the history of both people: reports, cancellations, warnings, rating', async () => {
    const w = await world();
    // An older booking cancelled, and a report filed by the client against the provider (this booking).
    await prisma.booking.create({
      data: {
        clientId: w.client.id,
        providerId: w.profile.id,
        scheduledAt: new Date('2026-12-01T09:00:00.000Z'),
        address: 'Rue de la République, Ben Arous',
        description: 'Ancienne demande.',
        status: 'CANCELLED',
      },
    });
    const report = await prisma.report.create({
      data: {
        reporterId: w.client.id,
        bookingId: w.booking.id,
        reason: 'NO_SHOW',
        description: 'Il ne est pas venu.',
      },
    });
    const warned = await warnRoute(
      new Request(`http://localhost/api/admin/users/${w.providerUser.id}/warnings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${w.adminToken}` },
        body: JSON.stringify({ reportId: report.id, reason: 'NO_SHOW' }),
      }),
      { params: Promise.resolve({ id: w.providerUser.id }) },
    );
    expect(warned.status).toBe(201);

    const { evidence: e } = await (await evidence(w.adminToken, w.booking.id, report.id)).json();

    expect(e.history.provider).toMatchObject({
      userId: w.providerUser.id,
      reportsAgainst: 1,
      cancelledBookings: 1,
      completedBookings: 0,
      rating: { average: 4.5, count: 8 },
      warnings: { total: 1, inLast3Months: 1, noShow: 1 },
    });
    expect(e.history.provider.warnings.latest).toHaveLength(1);
    expect(e.history.client).toMatchObject({
      userId: w.client.id,
      reportsAgainst: 0,
      cancelledBookings: 1,
      rating: null,
      warnings: { total: 0, noShow: 0, latest: [] },
    });
  });
});

describe('the confirmation of each booking', () => {
  it('is required only for a client flagged by the warning steps', async () => {
    const w = await world();
    expect(await mustConfirmBooking(w.client.id)).toBe(false);
    expect(await confirmationGiven(w.client.id, undefined)).toBe(true);

    await prisma.user.update({ where: { id: w.client.id }, data: { confirmEachBooking: true } });

    expect(await mustConfirmBooking(w.client.id)).toBe(true);
    expect(await confirmationGiven(w.client.id, undefined)).toBe(false);
    expect(await confirmationGiven(w.client.id, false)).toBe(false);
    expect(await confirmationGiven(w.client.id, true)).toBe(true);
    // Somebody else is not affected.
    expect(await confirmationGiven(w.providerUser.id, undefined)).toBe(true);
  });
});
