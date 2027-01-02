import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/geo/place/route';
import { signToken } from '@/lib/auth/session';
import { resetRateLimits } from '@/lib/geo/rate-limit';

// No database and no network: Prisma gives a user, and `fetch` (the place service) is replaced.
const prismaMock = vi.hoisted(() => ({ user: { findUnique: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const SECRET = 'test-secret-for-geo-place-route-tests-0123456789abcdef';

function photon(features: unknown[]) {
  fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ features }) });
}

const ezzahra = {
  geometry: { coordinates: [10.3046, 36.7468] },
  properties: {
    name: 'Ezzahra',
    type: 'city',
    countrycode: 'TN',
    state: 'Gouvernorat Ben Arous',
  },
};

async function detect(query: string, as: string | null = 'user-1'): Promise<Response> {
  const headers: Record<string, string> = {};
  if (as !== null)
    headers.Authorization = `Bearer ${await signToken({ userId: as, role: 'CLIENT' })}`;
  return GET(new Request(`http://localhost/api/geo/place${query}`, { headers }));
}

// Each test asks about its own point, because the answers of the route are cached.
let counter = 0;
const point = () => `?lat=${36 + ++counter / 10}&lng=10.1`;

beforeEach(() => {
  vi.stubEnv('JWT_SECRET', SECRET);
  resetRateLimits();
  fetchMock.mockReset();
  prismaMock.user.findUnique.mockReset().mockImplementation(async ({ where }) => ({
    id: where.id,
    role: 'CLIENT',
    name: 'Amine',
    email: 'amine@example.tn',
    phone: '+21622123456',
    createdAt: new Date(0),
    emailVerifiedAt: null,
    passwordChangedAt: null,
    deletedAt: null,
    providerProfile: null,
  }));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GET /api/geo/place', () => {
  it('answers 401 without a token, and never calls the service', async () => {
    const response = await detect('?lat=36.7&lng=10.3', null);

    expect(response.status).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers the area of the point, with the cache header', async () => {
    photon([ezzahra]);

    const response = await detect('?lat=36.7468&lng=10.3046&language=fr');

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=300');
    expect(await response.json()).toEqual({
      place: {
        name: 'Ezzahra',
        label: 'Ezzahra, Ben Arous',
        latitude: 36.7468,
        longitude: 10.3046,
        kind: 'city',
        source: 'photon',
        approximate: true,
      },
    });
  });

  it('is open to a client, a provider and an admin', async () => {
    for (const role of ['CLIENT', 'PROVIDER', 'ADMIN']) {
      prismaMock.user.findUnique.mockImplementation(async ({ where }) => ({
        id: where.id,
        role,
        name: 'X',
        email: 'x@example.tn',
        phone: '+21622123456',
        createdAt: new Date(0),
        emailVerifiedAt: null,
        passwordChangedAt: null,
        deletedAt: null,
        providerProfile: null,
      }));
      photon([ezzahra]);
      const token = await signToken({ userId: `u-${role}`, role: role as 'CLIENT' });
      const response = await GET(
        new Request(`http://localhost/api/geo/place${point()}`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      );
      expect(response.status).toBe(200);
    }
  });

  it('answers place null when nothing is found (the sea), and keeps that answer', async () => {
    photon([]);
    const query = '?lat=37.2&lng=11';

    expect(await (await detect(query)).json()).toEqual({ place: null });
    expect(await (await detect(query)).json()).toEqual({ place: null });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('answers 400 for a missing or wrong point, and does not call the service', async () => {
    for (const query of ['', '?lat=36.7', '?lat=abc&lng=10', '?lat=95&lng=10', '?lat=36&lng=200']) {
      const response = await detect(query);
      expect(response.status).toBe(400);
      expect((await response.json()).error.code).toBe('VALIDATION_ERROR');
    }
    const language = await detect('?lat=36.7&lng=10.3&language=de');
    expect(language.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('does not call the service again for a pin moved a few metres', async () => {
    photon([ezzahra]);

    await detect('?lat=36.5001&lng=10.2001');
    await detect('?lat=36.50014&lng=10.20012');

    // One question for the streets and one for the areas, then the answer is kept.
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('sends only the point to the service', async () => {
    photon([ezzahra]);

    await detect(point());

    const [url, init] = fetchMock.mock.calls[0];
    expect(new URL(String(url)).searchParams.has('q')).toBe(false);
    expect(JSON.stringify(init)).not.toContain('Amine');
    expect(JSON.stringify(init)).not.toContain('Bearer');
  });

  it('answers 502 PLACE_SEARCH_UNAVAILABLE when the service fails, and does not keep it', async () => {
    fetchMock.mockRejectedValue(new Error('offline'));
    const query = point();

    const failed = await detect(query);
    expect(failed.status).toBe(502);
    expect((await failed.json()).error.code).toBe('PLACE_SEARCH_UNAVAILABLE');

    photon([ezzahra]);
    expect((await detect(query)).status).toBe(200);
  });

  it('answers 429 with Retry-After after 30 requests in a minute, for that user only', async () => {
    photon([ezzahra]);
    for (let index = 0; index < 30; index += 1) {
      expect((await detect(point())).status).toBe(200);
    }

    const response = await detect(point());
    expect(response.status).toBe(429);
    expect(Number(response.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect((await detect(point(), 'user-2')).status).toBe(200);
  });
});
