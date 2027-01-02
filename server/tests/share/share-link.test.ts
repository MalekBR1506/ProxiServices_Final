import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET as getMyLink } from '@/app/api/provider/share/route';
import { GET as getLink, POST as openLink } from '@/app/api/share/[slug]/route';
import { signToken } from '@/lib/auth/session';
import { ensureShareSlug } from '@/lib/share/service';
import { isSlug, makeSlug, randomSuffix, slugBase, SLUG_MAX } from '@/lib/share/slug';

// No database: Prisma is replaced by a fake with in-memory users, provider profiles and referrals. The
// fake applies the unique rules of the schema (one slug per provider, one referral per client and
// provider) by throwing P2002 like Prisma does, and the listing rule it receives in `where`.
type Row = Record<string, unknown>;
type Profile = {
  id: string;
  userId: string;
  status: string;
  services: number;
  shareSlug: string | null;
  name: string;
};
type Referral = { providerId: string; clientId: string };

const db = vi.hoisted(() => ({
  users: [] as Row[],
  profiles: [] as unknown[],
  referrals: [] as unknown[],
}));
const profiles = () => db.profiles as Profile[];
const referrals = () => db.referrals as Referral[];

const prismaMock = vi.hoisted(() => ({
  user: { findUnique: vi.fn() },
  providerProfile: { findUnique: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  providerReferral: { count: vi.fn(), create: vi.fn() },
}));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const SECRET = 'test-secret-for-share-link-route-tests-0123456789abcdef';

function uniqueClash(): Error {
  return Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
}

function makeProfile(id: string, over: Partial<Profile> = {}): Profile {
  return {
    id,
    userId: `user-of-${id}`,
    status: 'APPROVED',
    services: 1,
    shareSlug: null,
    name: 'Sami Trabelsi',
    ...over,
  };
}

// A fixed sequence for the random end of the slug: each call gives the next value.
function sequence(values: number[]): () => number {
  let index = 0;
  return () => values[index++ % values.length];
}

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  db.users = [
    { id: 'client-1', role: 'CLIENT', name: 'Amine' },
    { id: 'client-2', role: 'CLIENT', name: 'Leila' },
    { id: 'user-of-p-ok', role: 'PROVIDER', name: 'Sami Trabelsi' },
    { id: 'user-of-p-new', role: 'PROVIDER', name: 'Hédi Ben Salah' },
    { id: 'provider-no-profile', role: 'PROVIDER', name: 'Nour' },
    { id: 'admin-1', role: 'ADMIN', name: 'Admin' },
  ];
  db.profiles = [
    makeProfile('p-ok', { shareSlug: 'sami-trabelsi-k3x9' }),
    makeProfile('p-new', { name: 'Hédi Ben Salah' }),
    makeProfile('p-pending', { status: 'PENDING', shareSlug: 'pending-abcd' }),
    makeProfile('p-no-service', { services: 0, shareSlug: 'empty-abcd' }),
  ];
  db.referrals = [];

  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where, select }) => {
    const row = db.users.find((candidate) => candidate.id === where.id);
    if (!row) return null;
    const result: Row = {};
    for (const key of Object.keys(select)) result[key] = row[key];
    if (select.providerProfile) {
      const own = profiles().find((profile) => profile.userId === row.id);
      result.providerProfile = own ? { status: own.status } : null;
    }
    return result;
  });
  prismaMock.providerProfile.findUnique.mockReset().mockImplementation(async ({ where }) => {
    const found = profiles().find((profile) => profile.userId === where.userId);
    return found ? { id: found.id, shareSlug: found.shareSlug, user: { name: found.name } } : null;
  });
  prismaMock.providerProfile.updateMany.mockReset().mockImplementation(async ({ where, data }) => {
    if (profiles().some((profile) => profile.shareSlug === data.shareSlug)) throw uniqueClash();
    const hits = profiles().filter(
      (profile) => profile.id === where.id && profile.shareSlug === where.shareSlug,
    );
    for (const profile of hits) profile.shareSlug = data.shareSlug;
    return { count: hits.length };
  });
  prismaMock.providerProfile.findFirst.mockReset().mockImplementation(async ({ where }) => {
    const found = profiles().find(
      (profile) =>
        profile.shareSlug === where.shareSlug &&
        profile.status === where.status &&
        (where.services?.some === undefined || profile.services > 0),
    );
    return found ? { id: found.id } : null;
  });
  prismaMock.providerReferral.count.mockReset().mockImplementation(async ({ where }) => {
    const own = profiles().find((profile) => profile.userId === where.provider.userId);
    return referrals().filter((referral) => referral.providerId === own?.id).length;
  });
  prismaMock.providerReferral.create.mockReset().mockImplementation(async ({ data }) => {
    const exists = referrals().some(
      (referral) => referral.providerId === data.providerId && referral.clientId === data.clientId,
    );
    if (exists) throw uniqueClash();
    referrals().push({ providerId: data.providerId, clientId: data.clientId });
    return data;
  });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const tokenOf = (userId: string, role: 'CLIENT' | 'PROVIDER' | 'ADMIN') =>
  signToken({ userId, role });
const authHeaders = (token: string | null): Record<string, string> =>
  token === null ? {} : { Authorization: `Bearer ${token}` };

const myLink = async (token: string | null) =>
  getMyLink(new Request('http://localhost/api/provider/share', { headers: authHeaders(token) }));
const slugContext = (slug: string) => ({ params: Promise.resolve({ slug }) });
const readLink = async (token: string | null, slug: string) =>
  getLink(
    new Request(`http://localhost/api/share/${slug}`, { headers: authHeaders(token) }),
    slugContext(slug),
  );
const visit = async (token: string | null, slug: string) =>
  openLink(
    new Request(`http://localhost/api/share/${slug}`, {
      method: 'POST',
      headers: authHeaders(token),
    }),
    slugContext(slug),
  );

describe('the slug of a share link', () => {
  it('is made from the name in plain Latin letters', () => {
    expect(slugBase('Sami Trabelsi')).toBe('sami-trabelsi');
    expect(slugBase('Hédi Ben Salah')).toBe('hedi-ben-salah');
    expect(slugBase("  L'Électricien -- du Kram ")).toBe('l-electricien-du-kram');
  });

  it('uses "artisan" for a name with no Latin letter', () => {
    expect(slugBase('سامي الطرابلسي')).toBe('artisan');
    expect(slugBase('')).toBe('artisan');
  });

  it('keeps the name part short and never ends it with a dash', () => {
    const base = slugBase(`${'a'.repeat(39)} ${'b'.repeat(30)}`);
    expect(base.length).toBeLessThanOrEqual(40);
    expect(base.endsWith('-')).toBe(false);
  });

  it('ends with 4 random letters or digits that are easy to read', () => {
    expect(randomSuffix(sequence([0]))).toBe('aaaa');
    expect(randomSuffix(sequence([0.999]))).toBe('9999');
    expect(randomSuffix()).toMatch(/^[a-km-z2-9]{4}$/);
  });

  it('gives a slug that a link accepts', () => {
    const slug = makeSlug('Hédi Ben Salah', sequence([0.1, 0.2, 0.3, 0.4]));
    expect(slug).toMatch(/^hedi-ben-salah-[a-z0-9]{4}$/);
    expect(isSlug(slug)).toBe(true);
    expect(isSlug(makeSlug('x'.repeat(200)))).toBe(true);
  });

  it('refuses a slug with capitals, spaces, slashes, dashes at the ends or too long', () => {
    for (const bad of ['Sami', 'sami trabelsi', 'sami/../x', '-sami', 'sami-', 'sami--x', '']) {
      expect(isSlug(bad)).toBe(false);
    }
    expect(isSlug('a'.repeat(SLUG_MAX + 1))).toBe(false);
  });
});

describe('ensureShareSlug', () => {
  it('gives a provider a slug once and never changes it', async () => {
    const first = await ensureShareSlug('user-of-p-new', sequence([0]));
    expect(first).toEqual({ slug: 'hedi-ben-salah-aaaa' });
    const second = await ensureShareSlug('user-of-p-new', sequence([0.5]));
    expect(second).toEqual(first);
  });

  it('tries a new random end when the slug is already taken', async () => {
    profiles().push(makeProfile('p-twin', { userId: 'x', shareSlug: 'hedi-ben-salah-aaaa' }));
    const share = await ensureShareSlug(
      'user-of-p-new',
      sequence([0, 0, 0, 0, 0.5, 0.5, 0.5, 0.5]),
    );
    expect(share?.slug).not.toBe('hedi-ben-salah-aaaa');
    expect(share?.slug).toMatch(/^hedi-ben-salah-[a-z0-9]{4}$/);
  });

  it('gives up after a few clashes instead of looping for ever', async () => {
    profiles().push(makeProfile('p-twin', { userId: 'x', shareSlug: 'hedi-ben-salah-aaaa' }));
    await expect(ensureShareSlug('user-of-p-new', sequence([0]))).rejects.toThrow();
    expect(prismaMock.providerProfile.updateMany).toHaveBeenCalledTimes(5);
  });

  it('answers null for a user without a provider profile', async () => {
    expect(await ensureShareSlug('provider-no-profile')).toBeNull();
  });
});

describe('GET /api/provider/share', () => {
  it('answers the slug and the number of clients who came through the link', async () => {
    referrals().push(
      { providerId: 'p-ok', clientId: 'client-1' },
      { providerId: 'p-ok', clientId: 'client-2' },
      { providerId: 'p-new', clientId: 'client-1' },
    );
    const response = await myLink(await tokenOf('user-of-p-ok', 'PROVIDER'));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      share: { slug: 'sami-trabelsi-k3x9', referralCount: 2 },
    });
  });

  it('makes the slug on the first call, with a count of 0', async () => {
    const response = await myLink(await tokenOf('user-of-p-new', 'PROVIDER'));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.share.slug).toMatch(/^hedi-ben-salah-[a-z0-9]{4}$/);
    expect(body.share.referralCount).toBe(0);
  });

  it('is for providers only', async () => {
    expect((await myLink(null)).status).toBe(401);
    expect((await myLink(await tokenOf('client-1', 'CLIENT'))).status).toBe(403);
    expect((await myLink(await tokenOf('admin-1', 'ADMIN'))).status).toBe(403);
  });

  it('answers 404 for a provider without a profile', async () => {
    const response = await myLink(await tokenOf('provider-no-profile', 'PROVIDER'));
    expect(response.status).toBe(404);
  });
});

describe('GET /api/share/{slug}', () => {
  it('answers the provider of a link and counts nothing', async () => {
    const response = await readLink(await tokenOf('client-1', 'CLIENT'), 'sami-trabelsi-k3x9');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ providerId: 'p-ok' });
    expect(referrals()).toEqual([]);
  });

  it('needs a logged-in user', async () => {
    expect((await readLink(null, 'sami-trabelsi-k3x9')).status).toBe(401);
  });
});

describe('POST /api/share/{slug}', () => {
  it('counts a client once per provider', async () => {
    const token = await tokenOf('client-1', 'CLIENT');
    const first = await visit(token, 'sami-trabelsi-k3x9');
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ providerId: 'p-ok', counted: true });

    const again = await visit(token, 'sami-trabelsi-k3x9');
    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ providerId: 'p-ok', counted: false });
    expect(referrals()).toEqual([{ providerId: 'p-ok', clientId: 'client-1' }]);
  });

  it('counts two clients as two', async () => {
    await visit(await tokenOf('client-1', 'CLIENT'), 'sami-trabelsi-k3x9');
    await visit(await tokenOf('client-2', 'CLIENT'), 'sami-trabelsi-k3x9');
    const response = await myLink(await tokenOf('user-of-p-ok', 'PROVIDER'));
    expect((await response.json()).share.referralCount).toBe(2);
  });

  it('does not count a provider or an admin, not even the provider of the link', async () => {
    for (const [id, role] of [
      ['user-of-p-ok', 'PROVIDER'],
      ['user-of-p-new', 'PROVIDER'],
      ['admin-1', 'ADMIN'],
    ] as const) {
      const response = await visit(await tokenOf(id, role), 'sami-trabelsi-k3x9');
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ providerId: 'p-ok', counted: false });
    }
    expect(referrals()).toEqual([]);
  });

  it('answers 404 for an unknown slug, a bad slug or a provider that is not listed', async () => {
    const token = await tokenOf('client-1', 'CLIENT');
    for (const slug of ['nobody-abcd', 'Bad Slug', 'x'.repeat(65), 'pending-abcd', 'empty-abcd']) {
      const response = await visit(token, slug);
      expect(response.status).toBe(404);
      expect((await response.json()).error.code).toBe('NOT_FOUND');
    }
    expect(referrals()).toEqual([]);
  });

  it('does not read the database for a slug a link can not have', async () => {
    await visit(await tokenOf('client-1', 'CLIENT'), 'sami/../../x');
    expect(prismaMock.providerProfile.findFirst).not.toHaveBeenCalled();
  });

  it('needs a logged-in user', async () => {
    expect((await visit(null, 'sami-trabelsi-k3x9')).status).toBe(401);
    expect(referrals()).toEqual([]);
  });
});
