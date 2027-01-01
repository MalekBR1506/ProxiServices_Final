import { afterAll, beforeEach, describe, expect, it } from 'vitest';

import { PATCH as decideRoute } from '@/app/api/admin/trade-requests/[id]/route';
import { GET as adminNeeds } from '@/app/api/admin/needs/route';
import { POST as postNeed } from '@/app/api/needs/route';
import { NEEDS_LIMIT } from '@/lib/unmet-needs/limit';
import { signToken } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { resetRateLimits } from '@/lib/rate-limit';
import { deleteAccount } from '@/lib/account/delete';
import { needKeyword } from '@/lib/unmet-needs/normalize';

import { createUser, disconnectDb, resetDb } from '../../helpers/db';

// The unmet needs against the real test database: a client saves a need, the admin reads the groups, and
// accepting a trade request that creates a trade covers the matching needs. See docs/api-contract.md,
// "Unmet needs" and "Admin needs".

async function tokenOf(role: 'ADMIN' | 'CLIENT' | 'PROVIDER') {
  const { user } = await createUser({ role });
  return { user, token: await signToken({ userId: user.id, role }) };
}

function post(token: string | undefined, body: unknown) {
  return postNeed(
    new Request('http://localhost/api/needs', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

function listAsAdmin(token: string | undefined) {
  return adminNeeds(
    new Request('http://localhost/api/admin/needs', {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
}

beforeEach(async () => {
  await resetDb();
  await prisma.tradeRequest.deleteMany();
  resetRateLimits();
});
afterAll(disconnectDb);

describe('POST /api/needs', () => {
  it('saves the need as written, with its keyword, for a client', async () => {
    const { user, token } = await tokenOf('CLIENT');

    const response = await post(token, { text: ' Maçon ', governorate: 'Ariana' });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.need).toMatchObject({ text: 'Maçon', governorate: 'Ariana', status: 'OPEN' });
    expect(body.need).not.toHaveProperty('clientId');
    const stored = await prisma.unmetNeed.findMany();
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({
      clientId: user.id,
      text: 'Maçon',
      keyword: 'macon',
      status: 'OPEN',
    });
  });

  it('keeps the keyword of the chatbot, or the text without its stop words', async () => {
    const { token } = await tokenOf('CLIENT');

    await post(token, { text: 'je cherche un pisciniste', governorate: 'Sfax' });
    await post(token, { text: 'un truc pour mon bassin', keyword: 'Bassin' });

    const stored = await prisma.unmetNeed.findMany({ orderBy: { createdAt: 'asc' } });
    expect(stored.map((need) => need.keyword)).toEqual(['pisciniste', 'bassin']);
    expect(stored[0].governorate).toBe('Sfax');
  });

  it('is for clients only: 401 without a token, 403 for a provider and an admin', async () => {
    expect((await post(undefined, { text: 'x' })).status).toBe(401);
    for (const role of ['PROVIDER', 'ADMIN'] as const) {
      const { token } = await tokenOf(role);
      expect((await post(token, { text: 'jardinier' })).status).toBe(403);
    }
    expect(await prisma.unmetNeed.count()).toBe(0);
  });

  it('refuses a bad body with 400 and saves nothing', async () => {
    const { token } = await tokenOf('CLIENT');

    for (const body of [
      {},
      { text: '' },
      { text: 'a'.repeat(201) },
      { text: '???' },
      { text: 'x', a: 1 },
      { text: 'maçon', governorate: 'Paris' },
    ]) {
      expect((await post(token, body)).status, JSON.stringify(body)).toBe(400);
    }
    expect(await prisma.unmetNeed.count()).toBe(0);
  });

  it('limits a client to 10 needs per hour, with Retry-After, and counts each client alone', async () => {
    const first = await tokenOf('CLIENT');
    const second = await tokenOf('CLIENT');

    for (let index = 0; index < NEEDS_LIMIT.limit; index += 1) {
      expect((await post(first.token, { text: `besoin ${index}` })).status).toBe(201);
    }
    const refused = await post(first.token, { text: 'un de trop' });

    expect(refused.status).toBe(429);
    expect((await refused.json()).error.code).toBe('RATE_LIMITED');
    expect(Number(refused.headers.get('retry-after'))).toBeGreaterThan(0);
    expect((await post(second.token, { text: 'autre client' })).status).toBe(201);
    expect(await prisma.unmetNeed.count()).toBe(NEEDS_LIMIT.limit + 1);
  });
});

describe('GET /api/admin/needs', () => {
  it('is for admins only', async () => {
    expect((await listAsAdmin(undefined)).status).toBe(401);
    for (const role of ['CLIENT', 'PROVIDER'] as const) {
      expect((await listAsAdmin((await tokenOf(role)).token)).status).toBe(403);
    }
  });

  it('groups by keyword with counts, the OPEN ones first, and hides the clients', async () => {
    const { user } = await createUser({ role: 'CLIENT' });
    const admin = await tokenOf('ADMIN');
    const make = (text: string, status: 'OPEN' | 'COVERED' = 'OPEN') =>
      prisma.unmetNeed.create({
        data: { clientId: user.id, text, keyword: needKeyword(text), status },
      });
    await make('Piscine', 'COVERED');
    await make('Maçon');
    await make('macon');
    await make('Apiculteur');

    const response = await listAsAdmin(admin.token);
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.items.map((item: { keyword: string }) => item.keyword)).toEqual([
      'macon',
      'apiculteur',
      'piscine',
    ]);
    expect(body.items[0]).toMatchObject({ count: 2, openCount: 2, status: 'OPEN' });
    expect(body.items[0].samples).toHaveLength(2);
    expect(body.items[2]).toMatchObject({ count: 1, openCount: 0, status: 'COVERED' });
    expect(JSON.stringify(body)).not.toContain(user.id);
  });
});

describe('deleting the account of a client', () => {
  it('erases the text and the keyword of their needs and hides them from the admin list', async () => {
    const { user, password } = await createUser({ role: 'CLIENT' });
    const other = await createUser({ role: 'CLIENT' });
    const admin = await tokenOf('ADMIN');
    for (const text of ['Maçon', 'macon']) {
      await prisma.unmetNeed.create({
        data: { clientId: user.id, text, keyword: needKeyword(text), governorate: 'Ariana' },
      });
    }
    await prisma.unmetNeed.create({
      data: { clientId: other.user.id, text: 'Maçon pro', keyword: 'macon' },
    });

    const result = await deleteAccount({ id: user.id, role: 'CLIENT' }, password);

    expect(result).toEqual({ kind: 'deleted' });
    const mine = await prisma.unmetNeed.findMany({ where: { clientId: user.id } });
    expect(mine).toHaveLength(2);
    expect(mine.every((need) => need.text === '')).toBe(true);
    expect(mine.every((need) => need.keyword === '')).toBe(true);
    expect(mine.every((need) => need.governorate === 'Ariana')).toBe(true);
    const theirs = await prisma.unmetNeed.findMany({ where: { clientId: other.user.id } });
    expect(theirs[0].text).toBe('Maçon pro');

    const body = await (await listAsAdmin(admin.token)).json();
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ keyword: 'macon', count: 1 });
    expect(body.items[0].samples).toEqual(['Maçon pro']);
    expect(JSON.stringify(body)).not.toContain('Maçon"');
  });
});

describe('accepting a trade request that creates a trade', () => {
  const POOL = {
    slug: 'pool-care',
    nameFr: 'Entretien de piscine',
    nameAr: 'صيانة المسابح',
    nameEn: 'Pool care',
    icon: 'water',
  };

  async function acceptWith(category: typeof POOL) {
    const admin = await tokenOf('ADMIN');
    const { user } = await createUser({ role: 'PROVIDER' });
    const profile = await prisma.providerProfile.create({
      data: {
        userId: user.id,
        bio: 'Bio',
        phone: user.phone ?? '+21622123456',
        delegation: 'Tunis',
        status: 'APPROVED',
      },
    });
    const request = await prisma.tradeRequest.create({
      data: { providerId: profile.id, text: 'Entretien de piscine' },
    });
    return decideRoute(
      new Request(`http://localhost/api/admin/trade-requests/${request.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${admin.token}` },
        body: JSON.stringify({ status: 'ACCEPTED', category }),
      }),
      { params: Promise.resolve({ id: request.id }) },
    );
  }

  async function need(text: string) {
    const { user } = await createUser({ role: 'CLIENT' });
    return prisma.unmetNeed.create({
      data: { clientId: user.id, text, keyword: needKeyword(text) },
    });
  }

  it('marks the matching needs COVERED and leaves the others OPEN', async () => {
    const matching = await need('Entretien de piscine');
    const matchingAr = await need('صيانة المسابح');
    const other = await need('Apiculteur');

    const response = await acceptWith(POOL);

    expect(response.status).toBe(200);
    expect((await prisma.unmetNeed.findUniqueOrThrow({ where: { id: matching.id } })).status).toBe(
      'COVERED',
    );
    expect(
      (await prisma.unmetNeed.findUniqueOrThrow({ where: { id: matchingAr.id } })).status,
    ).toBe('COVERED');
    expect((await prisma.unmetNeed.findUniqueOrThrow({ where: { id: other.id } })).status).toBe(
      'OPEN',
    );
  });

  it('covers nothing when the trade already existed', async () => {
    await prisma.category.create({ data: POOL });
    const matching = await need('Entretien de piscine');

    const response = await acceptWith(POOL);

    expect(response.status).toBe(200);
    expect((await prisma.unmetNeed.findUniqueOrThrow({ where: { id: matching.id } })).status).toBe(
      'OPEN',
    );
  });
});
