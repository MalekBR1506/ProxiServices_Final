import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { PATCH as decideRoute } from '@/app/api/admin/trade-requests/[id]/route';
import { GET as listRoute } from '@/app/api/admin/trade-requests/route';
import * as adminLog from '@/lib/admin/log';
import { signToken } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The trade requests of the admin API against the real test database (npm run test:integration): the
// list, the decision, the trade that is created and given to the provider, and the log, in ONE
// transaction. See docs/api-contract.md, "Admin trade requests".

// The real log helper, that a test can make fail once.
vi.mock('@/lib/admin/log', async (importOriginal) => {
  const real = await importOriginal<typeof import('@/lib/admin/log')>();
  return { ...real, logAdminAction: vi.fn(real.logAdminAction) };
});

const GARDENING = {
  slug: 'gardening',
  nameFr: 'Jardinage',
  nameAr: 'بستنة',
  nameEn: 'Gardening',
  icon: 'leaf',
};

async function tokenOf(role: 'ADMIN' | 'CLIENT' | 'PROVIDER') {
  const { user } = await createUser({ role });
  if (role === 'PROVIDER') {
    await prisma.providerProfile.create({
      data: {
        userId: user.id,
        bio: 'Bio',
        phone: user.phone ?? '+21622123456',
        delegation: 'Tunis',
        status: 'APPROVED',
      },
    });
  }
  return { user, token: await signToken({ userId: user.id, role }) };
}

async function providerWith(text: string, name = 'Sami Trabelsi') {
  const { user } = await createUser({ role: 'PROVIDER', name });
  const profile = await prisma.providerProfile.create({
    data: {
      userId: user.id,
      bio: 'Bio',
      phone: user.phone ?? '+21622123456',
      delegation: 'Ariana',
      status: 'APPROVED',
    },
  });
  const request = await prisma.tradeRequest.create({ data: { providerId: profile.id, text } });
  return { user, profile, request };
}

function list(token: string | undefined, query = '') {
  return listRoute(
    new Request(`http://localhost/api/admin/trade-requests${query}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
}

function decide(token: string | undefined, id: string, body: unknown) {
  return decideRoute(
    new Request(`http://localhost/api/admin/trade-requests/${id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
}

beforeEach(async () => {
  await resetDb();
  vi.mocked(adminLog.logAdminAction).mockClear();
});
afterAll(disconnectDb);

describe('who may call the routes', () => {
  it('refuses nobody with 401, and a client or a provider with 403, and changes nothing', async () => {
    const { request } = await providerWith('Pisciniste');
    const client = await tokenOf('CLIENT');
    const provider = await tokenOf('PROVIDER');
    const body = { status: 'REFUSED', reason: 'Not a trade' };

    expect((await list(undefined)).status).toBe(401);
    expect((await decide(undefined, request.id, body)).status).toBe(401);
    for (const { token } of [client, provider]) {
      expect((await list(token)).status).toBe(403);
      expect((await decide(token, request.id, body)).status).toBe(403);
    }

    expect(
      await prisma.tradeRequest.findUniqueOrThrow({ where: { id: request.id } }),
    ).toMatchObject({
      status: 'PENDING',
      decidedAt: null,
    });
    expect(await prisma.adminAction.count()).toBe(0);
  });
});

describe('GET /api/admin/trade-requests', () => {
  it('lists the PENDING requests first, the oldest first, then the decided ones', async () => {
    const { token } = await tokenOf('ADMIN');
    const old = await providerWith('Pisciniste');
    const refused = await providerWith('Magicien');
    const recent = await providerWith('Apiculteur');
    await prisma.tradeRequest.update({
      where: { id: old.request.id },
      data: { createdAt: new Date('2026-12-01T10:00:00Z') },
    });
    await prisma.tradeRequest.update({
      where: { id: refused.request.id },
      data: { status: 'REFUSED', reason: 'No', createdAt: new Date('2026-11-01T10:00:00Z') },
    });
    await prisma.tradeRequest.update({
      where: { id: recent.request.id },
      data: { createdAt: new Date('2026-12-10T10:00:00Z') },
    });

    const response = await list(token);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.items.map((item: { text: string }) => item.text)).toEqual([
      'Pisciniste',
      'Apiculteur',
      'Magicien',
    ]);
    expect(body).toMatchObject({ page: 1, limit: 20, total: 3 });
  });

  it('says who asks, without their email or phone', async () => {
    const { token } = await tokenOf('ADMIN');
    const { profile } = await providerWith('Pisciniste');

    const body = await (await list(token)).json();

    expect(body.items[0]).toEqual({
      id: expect.any(String),
      text: 'Pisciniste',
      status: 'PENDING',
      reason: null,
      createdAt: expect.any(String),
      decidedAt: null,
      provider: { id: profile.id, name: 'Sami Trabelsi', delegation: 'Ariana', categories: [] },
    });
    expect(JSON.stringify(body)).not.toMatch(/@test\.tn|\+216/);
  });

  it('filters on the status and pages the answer', async () => {
    const { token } = await tokenOf('ADMIN');
    await providerWith('Un');
    await providerWith('Deux');
    const third = await providerWith('Trois');
    await prisma.tradeRequest.update({
      where: { id: third.request.id },
      data: { status: 'ACCEPTED' },
    });

    const pending = await (await list(token, '?status=PENDING')).json();
    const page = await (await list(token, '?limit=2&page=2')).json();

    expect(pending.total).toBe(2);
    expect(pending.items.every((item: { status: string }) => item.status === 'PENDING')).toBe(true);
    expect(page).toMatchObject({ page: 2, limit: 2, total: 3 });
    expect(page.items).toHaveLength(1);
    expect(page.items[0].status).toBe('ACCEPTED');
  });

  it('refuses a status or a page that does not exist', async () => {
    const { token } = await tokenOf('ADMIN');

    const status = await list(token, '?status=DONE');
    const page = await list(token, '?page=0');

    expect(status.status).toBe(400);
    expect((await status.json()).error.fields.status).toBeDefined();
    expect(page.status).toBe(400);
  });
});

describe('PATCH /api/admin/trade-requests/[id], ACCEPTED', () => {
  it('creates the trade, gives it to the provider and writes the log', async () => {
    const admin = await tokenOf('ADMIN');
    const { profile, request } = await providerWith('Jardinier');

    const response = await decide(admin.token, request.id, {
      status: 'ACCEPTED',
      category: GARDENING,
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.categoryCreated).toBe(true);
    expect(body.category).toMatchObject(GARDENING);
    expect(body.tradeRequest).toMatchObject({ id: request.id, status: 'ACCEPTED', reason: null });
    expect(body.tradeRequest.decidedAt).toEqual(expect.any(String));

    const stored = await prisma.providerProfile.findUniqueOrThrow({
      where: { id: profile.id },
      select: { categories: { select: { slug: true } } },
    });
    expect(stored.categories).toEqual([{ slug: 'gardening' }]);
    expect(await prisma.category.count({ where: { slug: 'gardening' } })).toBe(1);
    expect(await prisma.adminAction.findMany()).toMatchObject([
      {
        adminId: admin.user.id,
        action: 'TRADE_REQUEST_ACCEPTED',
        targetType: 'TRADE_REQUEST',
        targetId: request.id,
        note: 'gardening',
      },
    ]);
  });

  it('uses the trade that already has this slug, as it is', async () => {
    const admin = await tokenOf('ADMIN');
    await prisma.category.create({ data: GARDENING });
    const { profile, request } = await providerWith('Jardinier');

    const response = await decide(admin.token, request.id, {
      status: 'ACCEPTED',
      category: { ...GARDENING, nameFr: 'Autre nom', icon: 'flower' },
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.categoryCreated).toBe(false);
    expect(body.category).toMatchObject({ nameFr: 'Jardinage', icon: 'leaf' });
    expect(await prisma.category.count()).toBe(1);
    expect(
      await prisma.providerProfile.count({ where: { id: profile.id, categories: { some: {} } } }),
    ).toBe(1);
  });

  it('is fine when the provider already has the trade', async () => {
    const admin = await tokenOf('ADMIN');
    const { profile, request } = await providerWith('Jardinier');
    const category = await prisma.category.create({ data: GARDENING });
    await prisma.providerProfile.update({
      where: { id: profile.id },
      data: { categories: { connect: { id: category.id } } },
    });

    const response = await decide(admin.token, request.id, {
      status: 'ACCEPTED',
      category: GARDENING,
    });

    expect(response.status).toBe(200);
    const stored = await prisma.providerProfile.findUniqueOrThrow({
      where: { id: profile.id },
      select: { categories: true },
    });
    expect(stored.categories).toHaveLength(1);
  });

  it('refuses a body without the trade, with the field that is wrong, and changes nothing', async () => {
    const admin = await tokenOf('ADMIN');
    const { request } = await providerWith('Jardinier');

    const none = await decide(admin.token, request.id, { status: 'ACCEPTED' });
    const bad = await decide(admin.token, request.id, {
      status: 'ACCEPTED',
      category: { ...GARDENING, slug: 'Bad Slug', nameAr: '' },
    });

    expect(none.status).toBe(400);
    expect((await none.json()).error.fields.category).toBeDefined();
    expect(bad.status).toBe(400);
    const fields = (await bad.json()).error.fields;
    expect(fields['category.slug']).toBeDefined();
    expect(fields['category.nameAr']).toBeDefined();
    expect(await prisma.category.count()).toBe(0);
    expect(
      (await prisma.tradeRequest.findUniqueOrThrow({ where: { id: request.id } })).status,
    ).toBe('PENDING');
  });
});

describe('PATCH /api/admin/trade-requests/[id], REFUSED', () => {
  it('stores the reason, creates no trade and writes the log', async () => {
    const admin = await tokenOf('ADMIN');
    const { request } = await providerWith('Magicien');

    const response = await decide(admin.token, request.id, {
      status: 'REFUSED',
      reason: '  Not a home service  ',
    });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body).toMatchObject({
      tradeRequest: { status: 'REFUSED', reason: 'Not a home service' },
      category: null,
      categoryCreated: false,
    });
    expect(await prisma.category.count()).toBe(0);
    expect(await prisma.adminAction.findMany()).toMatchObject([
      {
        action: 'TRADE_REQUEST_REFUSED',
        targetType: 'TRADE_REQUEST',
        targetId: request.id,
        note: 'Not a home service',
      },
    ]);
  });

  it('needs a reason', async () => {
    const admin = await tokenOf('ADMIN');
    const { request } = await providerWith('Magicien');

    for (const body of [
      { status: 'REFUSED' },
      { status: 'REFUSED', reason: '' },
      { status: 'REFUSED', reason: '   ' },
      { status: 'REFUSED', reason: 'x'.repeat(501) },
    ]) {
      const response = await decide(admin.token, request.id, body);
      expect(response.status).toBe(400);
      expect((await response.json()).error.fields.reason).toBeDefined();
    }
    expect(
      (await prisma.tradeRequest.findUniqueOrThrow({ where: { id: request.id } })).status,
    ).toBe('PENDING');
    expect(await prisma.adminAction.count()).toBe(0);
  });
});

describe('the rules of a decision', () => {
  it('answers 404 for a request that does not exist, and logs nothing', async () => {
    const admin = await tokenOf('ADMIN');

    const response = await decide(admin.token, 'nope', {
      status: 'REFUSED',
      reason: 'Not a trade',
    });

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
    expect(await prisma.adminAction.count()).toBe(0);
  });

  it('answers 409 for a request that was already decided, and changes nothing', async () => {
    const admin = await tokenOf('ADMIN');
    const { request } = await providerWith('Jardinier');
    await decide(admin.token, request.id, { status: 'REFUSED', reason: 'First answer' });

    const again = await decide(admin.token, request.id, {
      status: 'ACCEPTED',
      category: GARDENING,
    });

    expect(again.status).toBe(409);
    expect((await again.json()).error.code).toBe('INVALID_TRANSITION');
    const stored = await prisma.tradeRequest.findUniqueOrThrow({ where: { id: request.id } });
    expect(stored).toMatchObject({ status: 'REFUSED', reason: 'First answer' });
    expect(await prisma.category.count()).toBe(0);
    expect(await prisma.adminAction.count()).toBe(1);
  });

  it('lets only one of two decisions made together win', async () => {
    const admin = await tokenOf('ADMIN');
    const { request } = await providerWith('Jardinier');

    const results = await Promise.all([
      decide(admin.token, request.id, { status: 'ACCEPTED', category: GARDENING }),
      decide(admin.token, request.id, { status: 'REFUSED', reason: 'At the same time' }),
    ]);

    expect(results.map((response) => response.status).sort()).toEqual([200, 409]);
    expect(await prisma.adminAction.count()).toBe(1);
  });

  it('changes nothing when the log can not be written (nothing is half done)', async () => {
    const admin = await tokenOf('ADMIN');
    const { profile, request } = await providerWith('Jardinier');
    vi.mocked(adminLog.logAdminAction).mockRejectedValueOnce(new Error('disk full'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    const response = await decide(admin.token, request.id, {
      status: 'ACCEPTED',
      category: GARDENING,
    });

    expect(response.status).toBe(500);
    expect((await response.json()).error.code).toBe('INTERNAL_ERROR');
    expect(
      (await prisma.tradeRequest.findUniqueOrThrow({ where: { id: request.id } })).status,
    ).toBe('PENDING');
    expect(await prisma.category.count()).toBe(0);
    expect(
      await prisma.providerProfile.count({ where: { id: profile.id, categories: { some: {} } } }),
    ).toBe(0);
    expect(await prisma.adminAction.count()).toBe(0);
    error.mockRestore();
  });

  it('refuses a body that is not a decision', async () => {
    const admin = await tokenOf('ADMIN');
    const { request } = await providerWith('Jardinier');

    for (const body of [{}, { status: 'PENDING' }, { status: 'DONE' }, [], 'text']) {
      const response = await decide(admin.token, request.id, body);
      expect(response.status).toBe(400);
    }
  });
});
