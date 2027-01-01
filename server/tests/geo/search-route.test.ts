import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/geo/search/route';
import { signToken } from '@/lib/auth/session';
import { resetRateLimits } from '@/lib/geo/rate-limit';

// No database and no network: Prisma gives a user, and `fetch` (the search service) is replaced.
const prismaMock = vi.hoisted(() => ({ user: { findUnique: vi.fn() } }));
vi.mock('@/lib/prisma', () => ({ prisma: prismaMock }));

const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const SECRET = 'test-secret-for-geo-search-route-tests-0123456789abcdef';

function photon(names: string[], countrycode = 'TN') {
  fetchMock.mockResolvedValue({
    ok: true,
    status: 200,
    json: async () => ({
      features: names.map((name, index) => ({
        geometry: { coordinates: [10 + index / 10, 36.8] },
        properties: { name, countrycode, type: 'city', city: 'Tunis' },
      })),
    }),
  });
}

async function search(query: string, as: string | null = 'user-1'): Promise<Response> {
  const headers: Record<string, string> = {};
  if (as !== null)
    headers.Authorization = `Bearer ${await signToken({ userId: as, role: 'CLIENT' })}`;
  return GET(new Request(`http://localhost/api/geo/search${query}`, { headers }));
}

// Each test searches its own words, because the answers of the route are cached.
let counter = 0;
const words = () => `?q=place${++counter}`;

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

describe('GET /api/geo/search', () => {
  it('answers 401 without a token, and never calls the search service', async () => {
    const response = await search(words(), null);

    expect(response.status).toBe(401);
    expect((await response.json()).error.code).toBe('UNAUTHENTICATED');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers the places, best first, with the fields the picker needs', async () => {
    photon(['La Marsa', 'La Marsa Plage']);

    const response = await search('?q=la%20marsa');

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('private, max-age=300');
    expect(await response.json()).toEqual({
      results: [
        {
          name: 'La Marsa',
          label: 'La Marsa, Tunis',
          latitude: 36.8,
          longitude: 10,
          kind: 'city',
          source: 'photon',
        },
        {
          name: 'La Marsa Plage',
          label: 'La Marsa Plage, Tunis',
          latitude: 36.8,
          longitude: 10.1,
          kind: 'city',
          source: 'photon',
        },
      ],
    });
  });

  it('is open to a client, a provider and an admin', async () => {
    for (const role of ['CLIENT', 'PROVIDER', 'ADMIN']) {
      prismaMock.user.findUnique.mockResolvedValue({
        id: `u-${role}`,
        role,
        name: 'X',
        email: 'x@example.tn',
        phone: '+21622123456',
        createdAt: new Date(0),
        emailVerifiedAt: null,
        passwordChangedAt: null,
        deletedAt: null,
        providerProfile: null,
      });
      photon(['Tunis']);

      const response = await search(words(), `u-${role}`);

      expect(response.status, role).toBe(200);
    }
  });

  it('answers an empty list when nothing matches', async () => {
    photon([]);

    const response = await search(words());

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ results: [] });
  });

  it('answers 400 for a missing, too short or too long `q`, and does not call the service', async () => {
    for (const query of ['', '?q=', '?q=a', '?q=%20%20a%20', `?q=${'x'.repeat(101)}`]) {
      const response = await search(query);

      expect(response.status, query).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(Object.keys(body.error.fields)).toEqual(['q']);
      expect(response.headers.get('Cache-Control')).toBe('no-store');
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('answers 400 for a language that is not fr, en or ar', async () => {
    const response = await search('?q=tunis&language=de');

    expect(response.status).toBe(400);
    expect(Object.keys((await response.json()).error.fields)).toEqual(['language']);
  });

  it('accepts Arabic words and asks for the language of the request', async () => {
    photon(['المرسى']);

    const response = await search(`?q=${encodeURIComponent('المرسى')}&language=ar`);

    expect(response.status).toBe(200);
    const url = new URL(String(fetchMock.mock.calls[0][0]));
    expect(url.searchParams.get('q')).toBe('المرسى');
    expect(url.searchParams.has('lang')).toBe(false);
  });

  it('turns a Photon answer for "Ezzahra" into the places the picker shows', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        features: [
          {
            geometry: { coordinates: [10.3046, 36.7468] },
            properties: {
              name: 'Ezzahra',
              type: 'city',
              countrycode: 'TN',
              state: 'Gouvernorat Ben Arous',
            },
          },
          {
            geometry: { coordinates: [3.0, 36.7] },
            properties: { name: 'Ezzahra', type: 'city', countrycode: 'DZ' },
          },
        ],
      }),
    });

    const response = await search('?q=Ezzahra&language=fr');

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      results: [
        {
          name: 'Ezzahra',
          label: 'Ezzahra, Ben Arous',
          latitude: 36.7468,
          longitude: 10.3046,
          kind: 'city',
          source: 'photon',
        },
      ],
    });
  });

  it('keeps only places of Tunisia', async () => {
    photon(['Annaba'], 'DZ');

    const response = await search(words());

    expect(await response.json()).toEqual({ results: [] });
  });

  it('does not call the service again for the same words (capitals and spaces do not matter)', async () => {
    photon(['Sfax']);

    const first = await search('?q=Sfax%20%20ville');
    const second = await search('?q=sfax%20ville');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await second.json()).toEqual(await first.json());
  });

  it('asks again for another language, as the names change', async () => {
    photon(['Sousse']);

    await search('?q=sousse%20centre&language=fr');
    await search('?q=sousse%20centre&language=en');

    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('answers 502 PLACE_SEARCH_UNAVAILABLE when the service fails, and says nothing about it', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed: ECONNREFUSED photon.komoot.io'));

    const response = await search(words());

    expect(response.status).toBe(502);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    const body = await response.json();
    expect(body.error.code).toBe('PLACE_SEARCH_UNAVAILABLE');
    expect(JSON.stringify(body)).not.toMatch(/photon|ECONNREFUSED|komoot/i);
  });

  it('does not keep a failure: the next search asks the service again', async () => {
    const query = words();
    fetchMock.mockRejectedValueOnce(new TypeError('fetch failed'));
    photon(['Gabès']);

    const failed = await search(query);
    const retried = await search(query);

    expect(failed.status).toBe(502);
    expect(retried.status).toBe(200);
  });

  it('answers 429 with Retry-After after 30 searches in a minute, for that user only', async () => {
    photon(['Tunis']);
    for (let index = 0; index < 30; index += 1) {
      expect((await search(words(), 'user-busy')).status).toBe(200);
    }

    const response = await search(words(), 'user-busy');

    expect(response.status).toBe(429);
    expect((await response.json()).error.code).toBe('RATE_LIMITED');
    expect(Number(response.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect((await search(words(), 'user-calm')).status).toBe(200);
  });

  it('counts the searches that the cache answers too', async () => {
    photon(['Tunis']);
    const same = '?q=tunis%20medina';
    for (let index = 0; index < 30; index += 1) await search(same, 'user-cache');

    expect((await search(same, 'user-cache')).status).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  describe('when TomTom is set', () => {
    const photonBody = {
      features: [
        {
          geometry: { coordinates: [10.2, 36.8] },
          properties: {
            name: 'Les Berges du Lac II',
            countrycode: 'TN',
            type: 'city',
            city: 'Tunis',
          },
        },
      ],
    };
    const tomtomBody = { results: [] };

    // First call TomTom (too slow: it fails), then Photon. After that TomTom answers.
    function tomtomSlowOnce() {
      let tomtomCalls = 0;
      fetchMock.mockImplementation(async (url: unknown) => {
        if (String(url).includes('tomtom')) {
          tomtomCalls += 1;
          if (tomtomCalls === 1) throw new Error('timeout');
          return { ok: true, status: 200, json: async () => tomtomBody };
        }
        return { ok: true, status: 200, json: async () => photonBody };
      });
    }

    it('does not keep a Photon fallback: no-store, and the next search asks TomTom again', async () => {
      vi.stubEnv('TOMTOM_API_KEY', 'fake-key-for-tests');
      tomtomSlowOnce();
      const query = words();

      const first = await search(query);
      expect(first.headers.get('Cache-Control')).toBe('no-store');
      expect((await first.json()).results[0].source).toBe('photon');

      await search(query);
      const tomtomUrls = fetchMock.mock.calls.filter(([url]) => String(url).includes('tomtom'));
      expect(tomtomUrls).toHaveLength(2);
    });

    it('still keeps an answer of Photon when TomTom is not set', async () => {
      vi.stubEnv('TOMTOM_API_KEY', '');
      photon(['Sfax']);
      const query = words();

      const first = await search(query);
      expect(first.headers.get('Cache-Control')).toBe('private, max-age=300');
      await search(query);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
