import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { POST as decisionRoute } from '@/app/api/admin/reports/[id]/decision/route';
import { prisma } from '@/lib/prisma';

import { disconnectDb, resetDb } from '../../helpers/db';
import { disputeWorld, json } from '../../helpers/dispute';

// POST /api/admin/reports/{id}/decision against the real test database: one outcome with a reason,
// the report closed, the warning rules, the admin log and the notifications of both people.

beforeEach(resetDb);
afterAll(disconnectDb);

const decide = (token: string | undefined, id: string, body: unknown) =>
  decisionRoute(
    new Request(`http://localhost/api/admin/reports/${id}/decision`, json(token, 'POST', body)),
    {
      params: Promise.resolve({ id }),
    },
  );

const reason = 'Le prestataire ne s’est pas présenté.';

describe('who can decide', () => {
  it('is an admin only, and changes nothing for anybody else', async () => {
    const w = await disputeWorld();
    const body = { outcome: 'WARNING', reason };
    expect((await decide(undefined, w.report.id, body)).status).toBe(401);
    expect((await decide(w.tokens.client, w.report.id, body)).status).toBe(403);
    expect((await decide(w.tokens.provider, w.report.id, body)).status).toBe(403);

    const report = await prisma.report.findUniqueOrThrow({ where: { id: w.report.id } });
    expect(report).toMatchObject({ status: 'OPEN', outcome: null });
    expect(await prisma.userWarning.count()).toBe(0);
    expect(await prisma.notification.count()).toBe(0);
  });

  it('needs an outcome and a reason, and 404 for an unknown report', async () => {
    const w = await disputeWorld();
    for (const body of [
      {},
      { outcome: 'WARNING' },
      { outcome: 'WARNING', reason: '' },
      { outcome: 'WARNING', reason: '   ' },
      { outcome: 'REFUND', reason },
      { outcome: 'CREDIT', reason: 'x'.repeat(501) },
    ]) {
      expect((await decide(w.tokens.admin, w.report.id, body)).status).toBe(400);
    }
    expect((await decide(w.tokens.admin, 'nope', { outcome: 'CREDIT', reason })).status).toBe(404);
    expect((await prisma.report.findUniqueOrThrow({ where: { id: w.report.id } })).status).toBe(
      'OPEN',
    );
  });
});

describe('the outcomes', () => {
  it('NO_ACTION closes the report as REJECTED with the reason, and warns nobody', async () => {
    const w = await disputeWorld();

    const response = await decide(w.tokens.admin, w.report.id, {
      outcome: 'NO_ACTION',
      reason: 'Pas assez de preuves.',
    });

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = await response.json();
    expect(body.report).toMatchObject({
      status: 'REJECTED',
      outcome: 'NO_ACTION',
      adminNote: 'Pas assez de preuves.',
    });
    expect(body.effects).toBeNull();
    expect(await prisma.userWarning.count()).toBe(0);
    const row = await prisma.report.findUniqueOrThrow({ where: { id: w.report.id } });
    expect(row).toMatchObject({ status: 'REJECTED', outcome: 'NO_ACTION' });
    expect(row.resolvedAt).not.toBeNull();
  });

  it('WARNING closes the report as RESOLVED and warns the person the report is about', async () => {
    const w = await disputeWorld();

    const response = await decide(w.tokens.admin, w.report.id, { outcome: 'WARNING', reason });

    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.report).toMatchObject({ status: 'RESOLVED', outcome: 'WARNING' });
    expect(body.effects).toMatchObject({ warningsInLast3Months: 1, suspendedIndefinitely: false });
    const warnings = await prisma.userWarning.findMany();
    expect(warnings).toMatchObject([
      {
        userId: w.providerUser.id,
        reportId: w.report.id,
        reason: 'NO_SHOW',
        severity: 'NORMAL',
        note: reason,
      },
    ]);
  });

  it('counts toward the rules: the third warning in 3 months suspends for 7 days', async () => {
    const w = await disputeWorld();
    for (const n of [1, 2]) {
      await prisma.userWarning.create({
        data: {
          userId: w.providerUser.id,
          reportId: w.report.id,
          adminId: w.admin.id,
          reason: 'QUALITY',
          createdAt: new Date(Date.now() - n * 24 * 60 * 60 * 1000),
        },
      });
    }

    const body = await (
      await decide(w.tokens.admin, w.report.id, { outcome: 'WARNING', reason })
    ).json();

    expect(body.effects.warningsInLast3Months).toBe(3);
    expect(body.effects.suspendedUntil).not.toBeNull();
    expect(body.effects.suspendedIndefinitely).toBe(false);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: w.providerUser.id } });
    expect(user.suspendedUntil).not.toBeNull();
    expect(await prisma.adminAction.count({ where: { action: 'USER_SUSPENDED' } })).toBe(1);
  });

  it('SUSPENSION is a serious warning: suspended until an admin lifts it', async () => {
    const w = await disputeWorld();

    const body = await (
      await decide(w.tokens.admin, w.report.id, { outcome: 'SUSPENSION', reason })
    ).json();

    expect(body.report).toMatchObject({ status: 'RESOLVED', outcome: 'SUSPENSION' });
    expect(body.effects.suspendedIndefinitely).toBe(true);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: w.providerUser.id } });
    expect(user.suspendedIndefinitely).toBe(true);
    expect(await prisma.userWarning.findMany()).toMatchObject([{ severity: 'SERIOUS' }]);
  });

  it('CREDIT is only recorded: RESOLVED, no warning, no suspension', async () => {
    const w = await disputeWorld();

    const body = await (
      await decide(w.tokens.admin, w.report.id, { outcome: 'CREDIT', reason: 'Geste commercial.' })
    ).json();

    expect(body.report).toMatchObject({ status: 'RESOLVED', outcome: 'CREDIT' });
    expect(body.effects).toBeNull();
    expect(await prisma.userWarning.count()).toBe(0);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: w.providerUser.id } });
    expect(user).toMatchObject({ suspendedUntil: null, suspendedIndefinitely: false });
  });

  it('can turn a false report against its author (userId), and only for a person of the booking', async () => {
    const w = await disputeWorld();

    const stranger = await decide(w.tokens.admin, w.report.id, {
      outcome: 'WARNING',
      reason,
      userId: w.stranger.id,
    });
    expect(stranger.status).toBe(409);
    expect((await stranger.json()).error.code).toBe('USER_NOT_IN_REPORT');
    expect((await prisma.report.findUniqueOrThrow({ where: { id: w.report.id } })).status).toBe(
      'OPEN',
    );

    const author = await decide(w.tokens.admin, w.report.id, {
      outcome: 'WARNING',
      reason: 'Signalement abusif.',
      userId: w.client.id,
    });
    expect(author.status).toBe(200);
    expect(await prisma.userWarning.findMany()).toMatchObject([{ userId: w.client.id }]);
  });

  it('can not warn an admin', async () => {
    const w = await disputeWorld();
    const response = await decide(w.tokens.admin, w.report.id, {
      outcome: 'WARNING',
      reason,
      userId: w.admin.id,
    });
    expect(response.status).toBe(409);
    expect(await prisma.userWarning.count()).toBe(0);
  });
});

describe('a decision is final', () => {
  it('answers 409 for a report that is already closed and changes nothing', async () => {
    const w = await disputeWorld();
    expect((await decide(w.tokens.admin, w.report.id, { outcome: 'WARNING', reason })).status).toBe(
      200,
    );
    const warnings = await prisma.userWarning.count();
    const notifications = await prisma.notification.count();

    const again = await decide(w.tokens.admin, w.report.id, { outcome: 'SUSPENSION', reason });

    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('INVALID_TRANSITION');
    expect(await prisma.userWarning.count()).toBe(warnings);
    expect(await prisma.notification.count()).toBe(notifications);
    expect((await prisma.report.findUniqueOrThrow({ where: { id: w.report.id } })).outcome).toBe(
      'WARNING',
    );
  });

  it('works from IN_REVIEW too', async () => {
    const w = await disputeWorld();
    await prisma.report.update({ where: { id: w.report.id }, data: { status: 'IN_REVIEW' } });
    expect((await decide(w.tokens.admin, w.report.id, { outcome: 'CREDIT', reason })).status).toBe(
      200,
    );
  });
});

describe('the log and the notifications', () => {
  it('writes the decision in the admin log, with the outcome and the reason', async () => {
    const w = await disputeWorld();
    await decide(w.tokens.admin, w.report.id, { outcome: 'WARNING', reason });

    const logged = await prisma.adminAction.findMany({
      where: { action: 'REPORT_STATUS_CHANGED', targetId: w.report.id },
    });
    expect(logged).toHaveLength(1);
    expect(logged[0]?.adminId).toBe(w.admin.id);
    expect(logged[0]?.note).toBe(`OPEN -> RESOLVED: WARNING: ${reason}`);
    expect(await prisma.adminAction.count({ where: { action: 'USER_WARNED' } })).toBe(1);
  });

  it('tells both people the outcome and the reason, with a key and params', async () => {
    const w = await disputeWorld();
    await decide(w.tokens.admin, w.report.id, { outcome: 'WARNING', reason });

    const notes = await prisma.notification.findMany({ orderBy: { userId: 'asc' } });
    expect(notes.map((note) => note.userId).sort()).toEqual(
      [w.client.id, w.providerUser.id].sort(),
    );
    for (const note of notes) {
      expect(note.type).toBe('REPORT_DECIDED');
      expect(note.body).toContain(reason);
      expect(note.data).toEqual({
        reportId: w.report.id,
        bookingId: w.booking.id,
        outcome: 'WARNING',
        key: 'notifications.REPORT_DECIDED_WARNING',
        params: { reason },
      });
    }
  });

  it('tells nobody when the decision is refused', async () => {
    const w = await disputeWorld();
    await decide(w.tokens.admin, w.report.id, {
      outcome: 'WARNING',
      reason,
      userId: w.stranger.id,
    });
    expect(await prisma.notification.count()).toBe(0);
    expect(await prisma.adminAction.count()).toBe(0);
  });
});
