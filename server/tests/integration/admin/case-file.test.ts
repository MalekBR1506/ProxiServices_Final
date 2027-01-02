import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as evidenceRoute } from '@/app/api/admin/bookings/[id]/evidence/route';
import { prisma } from '@/lib/prisma';

import { disconnectDb, resetDb } from '../../helpers/db';
import { disputeWorld, json } from '../../helpers/dispute';

// The case file of a report (docs/api-contract.md, "Booking evidence"): the access rule, the log of
// each opening, the review, the cancelled-by, and the version of the reported person.

beforeEach(resetDb);
afterEach(() => vi.useRealTimers());
afterAll(disconnectDb);

const open = (token: string | undefined, bookingId: string, reportId?: string) =>
  evidenceRoute(
    new Request(
      `http://localhost/api/admin/bookings/${bookingId}/evidence${reportId ? `?reportId=${reportId}` : ''}`,
      json(token, 'GET'),
    ),
    { params: Promise.resolve({ id: bookingId }) },
  );

describe('who can open a case file', () => {
  it('is an admin only: 401 without a token, 403 to a client and a provider, nothing logged', async () => {
    const w = await disputeWorld();
    expect((await open(undefined, w.booking.id, w.report.id)).status).toBe(401);
    expect((await open(w.tokens.client, w.booking.id, w.report.id)).status).toBe(403);
    expect((await open(w.tokens.provider, w.booking.id, w.report.id)).status).toBe(403);
    expect(await prisma.adminAction.count({ where: { action: 'REPORT_OPENED' } })).toBe(0);
  });

  it('needs a report of this booking: without one, 400, and 404 for another booking or report', async () => {
    const w = await disputeWorld();
    const other = await prisma.booking.create({
      data: {
        clientId: w.client.id,
        providerId: w.profile.id,
        scheduledAt: new Date('2027-01-06T09:00:00.000Z'),
        address: 'Rue de la République, Ben Arous',
        description: 'Autre demande.',
        status: 'ACCEPTED',
      },
    });

    expect((await open(w.tokens.admin, w.booking.id)).status).toBe(400);
    // A booking that nobody reported has no case file, and the report of another booking does not open it.
    expect((await open(w.tokens.admin, other.id, w.report.id)).status).toBe(404);
    expect((await open(w.tokens.admin, other.id, 'nope')).status).toBe(404);
    expect((await open(w.tokens.admin, w.booking.id, 'nope')).status).toBe(404);
    expect(await prisma.adminAction.count({ where: { action: 'REPORT_OPENED' } })).toBe(0);
  });
});

describe('the log of the openings', () => {
  it('writes who, when and which report, at each opening', async () => {
    const w = await disputeWorld();

    expect((await open(w.tokens.admin, w.booking.id, w.report.id)).status).toBe(200);
    expect((await open(w.tokens.admin, w.booking.id, w.report.id)).status).toBe(200);

    const rows = await prisma.adminAction.findMany({ where: { action: 'REPORT_OPENED' } });
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      adminId: w.admin.id,
      targetType: 'REPORT',
      targetId: w.report.id,
    });
    expect(rows[0]?.createdAt).toBeInstanceOf(Date);
  });
});

describe('what the case file holds', () => {
  it('has the review and dates a cancellation as the client’s', async () => {
    const w = await disputeWorld();
    await prisma.booking.update({
      where: { id: w.booking.id },
      data: { status: 'CANCELLED', updatedAt: new Date('2027-01-03T08:00:00.000Z') },
    });
    await prisma.review.create({
      data: {
        bookingId: w.booking.id,
        clientId: w.client.id,
        providerId: w.profile.id,
        rating: 1,
        comment: 'Jamais venu.',
      },
    });

    const { evidence } = await (await open(w.tokens.admin, w.booking.id, w.report.id)).json();

    expect(evidence.review).toMatchObject({ rating: 1, comment: 'Jamais venu.' });
    expect(evidence.timeline.at(-1)).toMatchObject({ status: 'CANCELLED', by: 'CLIENT' });
  });

  it('has a null review when there is none', async () => {
    const w = await disputeWorld();
    const { evidence } = await (await open(w.tokens.admin, w.booking.id, w.report.id)).json();
    expect(evidence.review).toBeNull();
  });
});

describe('the version of the reported person', () => {
  it('says who the report is about and waits during the 48 hours', async () => {
    const w = await disputeWorld(new Date('2027-01-02T10:00:00.000Z'));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-03T10:00:00.000Z'));

    const { evidence } = await (await open(w.tokens.admin, w.booking.id, w.report.id)).json();

    expect(evidence.case).toMatchObject({
      reportId: w.report.id,
      respondent: { userId: w.providerUser.id, side: 'PROVIDER' },
      responseDeadline: '2027-01-04T10:00:00.000Z',
      response: null,
      responseStatus: 'WAITING',
      decision: null,
    });
  });

  it('shows "no answer" after 48 hours', async () => {
    const w = await disputeWorld(new Date('2027-01-02T10:00:00.000Z'));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2027-01-04T10:00:01.000Z'));

    const { evidence } = await (await open(w.tokens.admin, w.booking.id, w.report.id)).json();

    expect(evidence.case.responseStatus).toBe('NO_ANSWER');
    expect(evidence.case.response).toBeNull();
  });

  it('shows the answer, with its photos, once it was given', async () => {
    const w = await disputeWorld();
    await prisma.reportResponse.create({
      data: {
        reportId: w.report.id,
        responderId: w.providerUser.id,
        text: 'Le client était absent.',
        photos: ['/uploads/porte.jpg'],
      },
    });

    const { evidence } = await (await open(w.tokens.admin, w.booking.id, w.report.id)).json();

    expect(evidence.case.responseStatus).toBe('ANSWERED');
    expect(evidence.case.response).toMatchObject({
      text: 'Le client était absent.',
      photos: ['/uploads/porte.jpg'],
    });
  });

  it('shows the decision, and "no answer" when the report was closed before any answer', async () => {
    const w = await disputeWorld();
    await prisma.report.update({
      where: { id: w.report.id },
      data: {
        status: 'RESOLVED',
        outcome: 'CREDIT',
        adminNote: 'Geste commercial pour le client.',
        resolvedAt: new Date('2027-01-02T12:00:00.000Z'),
      },
    });

    const { evidence } = await (await open(w.tokens.admin, w.booking.id, w.report.id)).json();

    expect(evidence.case.responseStatus).toBe('NO_ANSWER');
    expect(evidence.case.decision).toEqual({
      outcome: 'CREDIT',
      reason: 'Geste commercial pour le client.',
      at: '2027-01-02T12:00:00.000Z',
    });
  });
});
