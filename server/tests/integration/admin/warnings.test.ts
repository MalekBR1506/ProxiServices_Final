import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { GET as logRoute } from '@/app/api/admin/log/route';
import { DELETE as liftRoute } from '@/app/api/admin/users/[id]/suspension/route';
import { GET as listRoute, POST as warnRoute } from '@/app/api/admin/users/[id]/warnings/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { GET as meRoute } from '@/app/api/auth/me/route';
import { signToken } from '@/lib/auth/session';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb, TEST_PASSWORD } from '../../helpers/db';

// The warnings of M37 against the real test database: who may warn, the steps (ranking, suspension,
// serious, no-shows), the end of a suspension and the admin log. The pure rules are in
// tests/admin/warning-rules.test.ts.

beforeEach(resetDb);
afterAll(disconnectDb);

const DAY = 24 * 60 * 60 * 1000;

async function world() {
  const { user: admin } = await createUser({ role: 'ADMIN' });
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
  const report = await prisma.report.create({
    data: {
      reporterId: client.id,
      bookingId: booking.id,
      reason: 'NO_SHOW',
      description: 'Le prestataire ne est pas venu.',
    },
  });
  return {
    admin,
    providerUser,
    profile,
    client,
    report,
    adminToken: await signToken({ userId: admin.id, role: 'ADMIN' }),
    clientToken: await signToken({ userId: client.id, role: 'CLIENT' }),
    providerToken: await signToken({ userId: providerUser.id, role: 'PROVIDER' }),
  };
}

const params = (id: string) => ({ params: Promise.resolve({ id }) });

function headers(token?: string) {
  return {
    'Content-Type': 'application/json',
    ...(token === undefined ? {} : { Authorization: `Bearer ${token}` }),
  };
}

function warn(token: string | undefined, userId: string, body: unknown) {
  return warnRoute(
    new Request(`http://localhost/api/admin/users/${userId}/warnings`, {
      method: 'POST',
      headers: headers(token),
      body: JSON.stringify(body),
    }),
    params(userId),
  );
}

const list = (token: string, userId: string) =>
  listRoute(
    new Request(`http://localhost/api/admin/users/${userId}/warnings`, { headers: headers(token) }),
    params(userId),
  );

const lift = (token: string, userId: string, body?: unknown) =>
  liftRoute(
    new Request(`http://localhost/api/admin/users/${userId}/suspension`, {
      method: 'DELETE',
      headers: headers(token),
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    params(userId),
  );

const login = (email: string) =>
  loginRoute(
    new Request('http://localhost/api/auth/login', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ email, password: TEST_PASSWORD }),
    }),
  );

const me = (token: string) =>
  meRoute(new Request('http://localhost/api/auth/me', { headers: headers(token) }));

async function warnN(
  w: Awaited<ReturnType<typeof world>>,
  userId: string,
  times: number,
  reason = 'OTHER',
) {
  let last!: Response;
  for (let i = 0; i < times; i += 1) {
    last = await warn(w.adminToken, userId, { reportId: w.report.id, reason });
    expect(last.status).toBe(201);
  }
  return last;
}

describe('who may give a warning', () => {
  it('refuses nobody logged in, a client and a provider; only an admin can', async () => {
    const w = await world();
    const body = { reportId: w.report.id, reason: 'NO_SHOW' };
    expect((await warn(undefined, w.providerUser.id, body)).status).toBe(401);
    expect((await warn(w.clientToken, w.providerUser.id, body)).status).toBe(403);
    expect((await warn(w.providerToken, w.providerUser.id, body)).status).toBe(403);
    expect(await prisma.userWarning.count()).toBe(0);
    expect((await warn(w.adminToken, w.providerUser.id, body)).status).toBe(201);
  });

  it('refuses to read the warnings or to lift a suspension for anybody but an admin', async () => {
    const w = await world();
    expect((await list(w.clientToken, w.providerUser.id)).status).toBe(403);
    expect((await lift(w.providerToken, w.providerUser.id)).status).toBe(403);
  });
});

describe('what a warning needs', () => {
  it('is always linked to a report of the person: unknown user, report, outsider, admin, bad body', async () => {
    const w = await world();
    const { user: outsider } = await createUser();
    const body = { reportId: w.report.id, reason: 'NO_SHOW' };
    expect((await warn(w.adminToken, 'nobody', body)).status).toBe(404);
    expect((await warn(w.adminToken, w.admin.id, body)).status).toBe(404);
    expect(
      (await warn(w.adminToken, w.providerUser.id, { reportId: 'nope', reason: 'NO_SHOW' })).status,
    ).toBe(404);
    const refused = await warn(w.adminToken, outsider.id, body);
    expect(refused.status).toBe(409);
    expect((await refused.json()).error.code).toBe('USER_NOT_IN_REPORT');
    expect((await warn(w.adminToken, w.providerUser.id, { reason: 'NO_SHOW' })).status).toBe(400);
    expect(await prisma.userWarning.count()).toBe(0);
  });

  it('can warn the client of the booking too, not only the provider', async () => {
    const w = await world();
    expect(
      (await warn(w.adminToken, w.client.id, { reportId: w.report.id, reason: 'OTHER' })).status,
    ).toBe(201);
  });
});

describe('the steps', () => {
  it('only warns at the 1st warning and writes it in the admin log', async () => {
    const w = await world();
    const response = await warn(w.adminToken, w.providerUser.id, {
      reportId: w.report.id,
      reason: 'NO_SHOW',
      note: 'Jamais venu',
    });
    const body = await response.json();
    expect(response.status).toBe(201);
    expect(body.warning).toMatchObject({
      reason: 'NO_SHOW',
      severity: 'NORMAL',
      note: 'Jamais venu',
    });
    expect(body.effects).toMatchObject({
      warningsInLast3Months: 1,
      suspendedUntil: null,
      suspendedIndefinitely: false,
      rankingPenaltyUntil: null,
    });
    const rows = await prisma.adminAction.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      adminId: w.admin.id,
      action: 'USER_WARNED',
      targetType: 'USER',
      targetId: w.providerUser.id,
    });
  });

  it('puts a provider down in the ranking at the 2nd warning, not suspended yet', async () => {
    const w = await world();
    await warnN(w, w.providerUser.id, 2);
    const profile = await prisma.providerProfile.findUniqueOrThrow({ where: { id: w.profile.id } });
    expect(profile.rankingPenaltyUntil).not.toBeNull();
    expect(profile.rankingPenaltyUntil!.getTime()).toBeGreaterThan(Date.now() + 80 * DAY);
    const user = await prisma.user.findUniqueOrThrow({ where: { id: w.providerUser.id } });
    expect(user.suspendedUntil).toBeNull();
  });

  it('suspends for 7 days at the 3rd warning in 3 months: no login, the old token stops, it is logged', async () => {
    const w = await world();
    expect((await me(w.providerToken)).status).toBe(200);
    const third = await warnN(w, w.providerUser.id, 3);
    const body = await third.json();
    expect(body.effects.warningsInLast3Months).toBe(3);
    const until = new Date(body.effects.suspendedUntil).getTime();
    expect(until).toBeGreaterThan(Date.now() + 6.9 * DAY);
    expect(until).toBeLessThan(Date.now() + 7.1 * DAY);

    const refused = await login(w.providerUser.email);
    expect(refused.status).toBe(403);
    expect((await refused.json()).error.code).toBe('ACCOUNT_SUSPENDED');
    expect((await me(w.providerToken)).status).toBe(401);

    const suspended = await prisma.adminAction.findMany({ where: { action: 'USER_SUSPENDED' } });
    expect(suspended).toHaveLength(1);
    expect(suspended[0]).toMatchObject({ targetType: 'USER', targetId: w.providerUser.id });
    expect(await prisma.adminAction.count({ where: { action: 'USER_WARNED' } })).toBe(3);
  });

  it('counts only the last 3 months: two old warnings do not make the new one a 3rd', async () => {
    const w = await world();
    const old = new Date(Date.now() - 100 * DAY);
    for (let i = 0; i < 2; i += 1) {
      await prisma.userWarning.create({
        data: {
          userId: w.providerUser.id,
          reportId: w.report.id,
          adminId: w.admin.id,
          reason: 'OTHER',
          createdAt: old,
        },
      });
    }
    const body = await (await warnN(w, w.providerUser.id, 1)).json();
    expect(body.effects.warningsInLast3Months).toBe(1);
    expect(body.effects.suspendedUntil).toBeNull();
    expect(body.effects.rankingPenaltyUntil).toBeNull();
    expect((await login(w.providerUser.email)).status).toBe(200);
  });

  it('lets the user in again when the 7 days are over', async () => {
    const w = await world();
    await warnN(w, w.providerUser.id, 3);
    expect((await login(w.providerUser.email)).status).toBe(403);
    await prisma.user.update({
      where: { id: w.providerUser.id },
      data: { suspendedUntil: new Date(Date.now() - 1000) },
    });
    expect((await login(w.providerUser.email)).status).toBe(200);
    expect((await me(w.providerToken)).status).toBe(200);
  });

  it('suspends until an admin lifts it for a serious warning, then lifts it and logs it', async () => {
    const w = await world();
    const body = await (
      await warn(w.adminToken, w.client.id, {
        reportId: w.report.id,
        reason: 'BEHAVIOUR',
        severity: 'SERIOUS',
        note: 'Menaces',
      })
    ).json();
    expect(body.effects.suspendedIndefinitely).toBe(true);
    expect((await login(w.client.email)).status).toBe(403);
    expect((await me(w.clientToken)).status).toBe(401);

    const lifted = await lift(w.adminToken, w.client.id, { note: 'Excuses reçues' });
    expect(lifted.status).toBe(200);
    expect((await login(w.client.email)).status).toBe(200);
    const row = await prisma.adminAction.findFirstOrThrow({
      where: { action: 'USER_SUSPENSION_LIFTED' },
    });
    expect(row).toMatchObject({
      targetId: w.client.id,
      note: 'Excuses reçues',
      adminId: w.admin.id,
    });
  });

  it('refuses to lift a suspension that does not exist, and answers 404 for an unknown user', async () => {
    const w = await world();
    const none = await lift(w.adminToken, w.client.id);
    expect(none.status).toBe(409);
    expect((await none.json()).error.code).toBe('NOT_SUSPENDED');
    expect((await lift(w.adminToken, 'nobody')).status).toBe(404);
  });

  it('asks a client with 3 no-shows to confirm each booking, and not a provider', async () => {
    const w = await world();
    await warnN(w, w.client.id, 2, 'NO_SHOW');
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: w.client.id } })).confirmEachBooking,
    ).toBe(false);
    const third = await warn(w.adminToken, w.client.id, {
      reportId: w.report.id,
      reason: 'NO_SHOW',
    });
    expect((await third.json()).effects.confirmEachBooking).toBe(true);
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: w.client.id } })).confirmEachBooking,
    ).toBe(true);

    await warnN(w, w.providerUser.id, 3, 'NO_SHOW');
    expect(
      (await prisma.user.findUniqueOrThrow({ where: { id: w.providerUser.id } }))
        .confirmEachBooking,
    ).toBe(false);
  });
});

describe('reading the warnings and the log', () => {
  it('lists the warnings newest first with where the user stands, and 404 for an unknown user', async () => {
    const w = await world();
    await warnN(w, w.providerUser.id, 2, 'PRICE');
    const response = await list(w.adminToken, w.providerUser.id);
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.warnings).toHaveLength(2);
    expect(body.warnings[0].admin).toEqual({ id: w.admin.id, name: w.admin.name });
    expect(body.summary).toMatchObject({
      total: 2,
      warningsInLast3Months: 2,
      suspendedUntil: null,
      suspendedIndefinitely: false,
    });
    expect(body.summary.rankingPenaltyUntil).not.toBeNull();
    expect((await list(w.adminToken, 'nobody')).status).toBe(404);
  });

  it('shows the user actions in the admin log, filtered on targetType USER', async () => {
    const w = await world();
    await warnN(w, w.providerUser.id, 3);
    const response = await logRoute(
      new Request('http://localhost/api/admin/log?targetType=USER', {
        headers: headers(w.adminToken),
      }),
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.items.map((item: { action: string }) => item.action).sort()).toEqual([
      'USER_SUSPENDED',
      'USER_WARNED',
      'USER_WARNED',
      'USER_WARNED',
    ]);
  });
});
