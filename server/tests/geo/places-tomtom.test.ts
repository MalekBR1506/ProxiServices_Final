import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { isPhotonFallback, PHOTON_TIMEOUT_MS, placeAt, searchPlaces } from '@/lib/geo/places';
import { TOMTOM_TIMEOUT_MS } from '@/lib/geo/tomtom';

// No network: `fetch` is replaced. TomTom and Photon get their own answers; the key is a fake value.
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

const FAKE_KEY = 'fake-key-for-tests';

type Answer = { status?: number; body?: unknown; error?: Error };
let tomtom: Answer;
let photon: Answer;

const isTomTom = (input: unknown) => new URL(String(input)).hostname === 'api.tomtom.com';
const tomtomCalls = () => fetchMock.mock.calls.filter(([input]) => isTomTom(input));
const photonCalls = () => fetchMock.mock.calls.filter(([input]) => !isTomTom(input));

function reply(answer: Answer) {
  if (answer.error) return Promise.reject(answer.error);
  const status = answer.status ?? 200;
  return Promise.resolve({ ok: status < 400, status, json: async () => answer.body });
}

beforeEach(() => {
  vi.stubEnv('TOMTOM_API_KEY', FAKE_KEY);
  tomtom = { body: { results: [] } };
  photon = { body: { features: [] } };
  fetchMock.mockImplementation((input: unknown) => reply(isTomTom(input) ? tomtom : photon));
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllEnvs();
});

// ---- answers in the shape of each service ----

function hit(address: Record<string, unknown>, over: Record<string, unknown> = {}) {
  return {
    type: 'Geography',
    position: { lat: 36.8625, lon: 10.1956 },
    address: { countryCode: 'TN', ...address },
    ...over,
  };
}

function reverseAnswer(
  address: Record<string, unknown>,
  position = '36.8065,10.1815',
  box = { northEast: '36.8070,10.1820', southWest: '36.8060,10.1810' },
) {
  return {
    addresses: [{ position, address: { countryCode: 'TN', boundingBox: box, ...address } }],
  };
}

const street = {
  streetName: 'Avenue Jean Jaurès',
  municipality: 'Tunis',
  countrySubdivision: 'Tunis',
};

function photonFeature(over: Record<string, unknown> = {}, coordinates = [10.3277, 36.8791]) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: {
      name: 'La Marsa',
      city: 'Tunis',
      state: 'Gouvernorat Tunis',
      countrycode: 'TN',
      type: 'district',
      ...over,
    },
  };
}

const tomtomUrl = () => new URL(String(tomtomCalls()[0][0]));

describe('searchPlaces with TomTom', () => {
  it('asks TomTom for the typed words: typeahead, Tunisia, 10 candidates', async () => {
    tomtom = { body: { results: [hit({ municipality: 'Ariana', countrySubdivision: 'Ariana' })] } };

    await searchPlaces('Ennasr', 'fr');

    const url = tomtomUrl();
    expect(decodeURIComponent(url.pathname)).toBe('/search/2/search/Ennasr.json');
    expect(url.searchParams.get('typeahead')).toBe('true');
    expect(url.searchParams.get('countrySet')).toBe('TN');
    expect(url.searchParams.get('limit')).toBe('10');
    // No shops, banks or cafés: places, streets and addresses only.
    expect(url.searchParams.get('idxSet')).toBe('Geo,Str,Xstr,Addr');
    expect(url.searchParams.get('key')).toBe(FAKE_KEY);
    expect(photonCalls()).toHaveLength(0);
  });

  it.each([
    ['fr', 'fr-FR'],
    ['en', 'fr-FR'],
    ['ar', 'ar'],
  ] as const)('asks TomTom in %s with the language %s', async (language, expected) => {
    await searchPlaces('Marsa', language);

    expect(tomtomUrl().searchParams.get('language')).toBe(expected);
  });

  it('builds a name and a one-script label without repeating a part', async () => {
    tomtom = {
      body: {
        results: [
          hit({
            municipalitySubdivision: 'Ben Arous Est',
            municipality: 'Ben Arous',
            countrySubdivision: 'Ben Arous',
          }),
          hit(
            {
              streetName: 'شارع الحبيب ثامر',
              municipality: 'Ben Arous',
              countrySubdivision: 'Ben Arous',
            },
            { type: 'Street' },
          ),
        ],
      },
    };

    const places = await searchPlaces('ben arous', 'fr');

    expect(places[0]).toMatchObject({ name: 'Ben Arous Est', label: 'Ben Arous Est, Ben Arous' });
    // The Arabic street is the title (kept), the town and governorate come once.
    expect(places[1].label).toBe('شارع الحبيب ثامر, Ben Arous');
  });

  it('keeps only Tunisia', async () => {
    tomtom = {
      body: {
        results: [
          hit({ municipality: 'Annaba', countryCode: 'DZ' }),
          hit({ municipality: 'Ghardimaou' }, { position: { lat: 36.45, lon: 8.43 } }),
          hit({ municipality: 'Out of the box' }, { position: { lat: 40.0, lon: 10.0 } }),
        ],
      },
    };
    photon = { body: { features: [photonFeature()] } };

    const places = await searchPlaces('x', 'fr');

    // Only Ghardimaou is usable, so TomTom answers and Photon is not asked.
    expect(places.map((place) => place.name)).toEqual(['Ghardimaou']);
    expect(photonCalls()).toHaveLength(0);
  });

  it('never gives the key back in a result', async () => {
    tomtom = { body: { results: [hit({ municipality: 'Ariana' })] } };

    const places = await searchPlaces('ariana', 'fr');

    expect(JSON.stringify(places)).not.toContain(FAKE_KEY);
  });
});

describe('searchPlaces falls back to Photon', () => {
  beforeEach(() => {
    photon = { body: { features: [photonFeature()] } };
  });

  it.each([
    ['answers 500', { status: 500 }],
    ['is over its limit (429)', { status: 429 }],
    ['refuses the key (403)', { status: 403 }],
    ['cannot be reached', { error: new TypeError(`fetch failed for key=${FAKE_KEY}`) }],
    ['is too slow', { error: new DOMException('timeout', 'TimeoutError') }],
    ['answers something unexpected', { body: { nothing: true } }],
  ] as const)('when TomTom %s', async (_name, answer) => {
    tomtom = answer;

    const places = await searchPlaces('La Marsa', 'fr');

    expect(places.map((place) => place.name)).toEqual(['La Marsa']);
    expect(tomtomCalls()).toHaveLength(1);
    expect(photonCalls()).toHaveLength(1);
  });

  it('when TomTom finds nothing', async () => {
    tomtom = { body: { results: [] } };

    const places = await searchPlaces('Sahloul', 'fr');

    expect(places).toHaveLength(1);
    expect(photonCalls()).toHaveLength(1);
  });

  it('when the key is not set: TomTom is not even called', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');

    const places = await searchPlaces('La Marsa', 'fr');

    expect(places).toHaveLength(1);
    expect(tomtomCalls()).toHaveLength(0);
  });

  it('gives a PlaceSearchError, without the key, when both services are down', async () => {
    tomtom = { error: new TypeError(`fetch failed for key=${FAKE_KEY}`) };
    photon = { status: 500 };

    const error = await searchPlaces('x', 'fr').catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(Error);
    expect(String((error as Error).message)).not.toContain(FAKE_KEY);
    expect(String((error as Error).cause ?? '')).not.toContain(FAKE_KEY);
  });
});

describe('placeAt with TomTom', () => {
  it('names the street first, then the town, in one script', async () => {
    tomtom = { body: reverseAnswer(street) };

    const place = await placeAt(36.8065, 10.1815, 'fr');

    expect(place).toMatchObject({
      name: 'Avenue Jean Jaurès',
      label: 'Avenue Jean Jaurès, Tunis',
      approximate: false,
    });
    expect(photonCalls()).toHaveLength(0);
  });

  it('does not repeat the town when it is also the governorate', async () => {
    tomtom = {
      body: reverseAnswer({
        streetName: 'Rue El Habib Thameur',
        municipality: 'Ben Arous',
        countrySubdivision: 'Ben Arous',
      }),
    };

    const place = await placeAt(36.8065, 10.1815, 'fr');

    expect(place?.label).toBe('Rue El Habib Thameur, Ben Arous');
  });

  it.each([
    ['fr', 'fr-FR'],
    ['en', 'fr-FR'],
    ['ar', 'ar'],
  ] as const)('asks TomTom in %s with the language %s', async (language, expected) => {
    tomtom = { body: reverseAnswer(street) };

    await placeAt(36.8065, 10.1815, language);

    expect(tomtomUrl().searchParams.get('language')).toBe(expected);
    expect(tomtomUrl().pathname).toBe('/search/2/reverseGeocode/36.8065,10.1815.json');
  });

  it('gives an Arabic street in Arabic, with the Arabic comma', async () => {
    tomtom = {
      body: reverseAnswer({
        streetName: 'نهج الحبيب ثامر',
        municipality: 'بن عروس',
        countrySubdivision: 'بن عروس',
      }),
    };

    const place = await placeAt(36.8065, 10.1815, 'ar');

    expect(place?.label).toBe('نهج الحبيب ثامر، بن عروس');
  });

  it('does not use an Arabic street for French: Photon gives the area', async () => {
    tomtom = {
      body: reverseAnswer({
        streetName: 'شارع الاتحاد',
        municipality: 'Ariana',
        countrySubdivision: 'Ariana',
      }),
    };
    photon = {
      body: { features: [photonFeature({ name: 'Ennozha', type: 'district', city: 'Ariana' })] },
    };

    const place = await placeAt(36.8065, 10.1815, 'fr');

    expect(place).toMatchObject({ name: 'Ennozha', approximate: true });
  });

  it('refuses a pin in the sea: TomTom knows a ferry line 7 km away, Photon knows no area', async () => {
    tomtom = {
      body: reverseAnswer(
        { streetName: 'Tunis - Marseille', municipality: 'Tunis', countrySubdivision: 'Tunis' },
        '36.961224,10.421179',
        { northEast: '37.454136,10.426595', southWest: '36.755201,10.293117' },
      ),
    };

    expect(await placeAt(36.95, 10.5, 'fr')).toBeNull();
    expect(photonCalls().length).toBeGreaterThan(0);
  });

  it('refuses a pin on the ferry line itself: its box is 78 km, not a street', async () => {
    tomtom = {
      body: reverseAnswer(
        { streetName: 'Tunis - Marseille', municipality: 'Tunis', countrySubdivision: 'Tunis' },
        '36.95,10.5',
        { northEast: '37.454136,10.426595', southWest: '36.755201,10.293117' },
      ),
    };

    expect(await placeAt(36.95, 10.5, 'fr')).toBeNull();
  });

  it('refuses a pin in the sea next to a real street 1.9 km away', async () => {
    tomtom = {
      body: reverseAnswer(
        {
          streetName: 'Avenue Habib Bourguiba',
          municipality: 'Korba',
          countrySubdivision: 'Nabeul',
        },
        '36.607845,10.881363',
        { northEast: '36.612088,10.884109', southWest: '36.595396,10.873585' },
      ),
    };

    expect(await placeAt(36.6, 10.9, 'fr')).toBeNull();
  });

  it('refuses a point in Algeria', async () => {
    tomtom = {
      body: reverseAnswer({ streetName: 'Rue 1', countryCode: 'DZ' }, '36.9,8.3'),
    };

    expect(await placeAt(36.9, 8.3, 'fr')).toBeNull();
  });

  it('refuses when TomTom knows nothing and Photon neither', async () => {
    tomtom = { body: { addresses: [] } };

    expect(await placeAt(37.45, 9.8, 'fr')).toBeNull();
  });
});

describe('placeAt falls back to Photon', () => {
  beforeEach(() => {
    photon = {
      body: {
        features: [
          photonFeature(
            { name: 'Avenue de la République', type: 'street', city: 'Mégrine' },
            [10.2189, 36.7531],
          ),
        ],
      },
    };
  });

  it.each([
    ['answers 500', { status: 500 }],
    ['is over its limit (429)', { status: 429 }],
    ['cannot be reached', { error: new TypeError('fetch failed') }],
    ['is too slow', { error: new DOMException('timeout', 'TimeoutError') }],
  ] as const)('when TomTom %s', async (_name, answer) => {
    tomtom = answer;

    const place = await placeAt(36.7531, 10.2189, 'fr');

    expect(place?.name).toBe('Avenue de la République');
    expect(photonCalls().length).toBeGreaterThan(0);
  });

  it('when the key is not set: TomTom is not even called', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');

    const place = await placeAt(36.7531, 10.2189, 'fr');

    expect(place?.name).toBe('Avenue de la République');
    expect(tomtomCalls()).toHaveLength(0);
  });
});

describe('the source of an answer', () => {
  it('says tomtom for TomTom suggestions and photon for the fallback', async () => {
    tomtom = { body: { results: [hit({ municipality: 'Ariana', countrySubdivision: 'Ariana' })] } };
    expect((await searchPlaces('ariana', 'fr')).map((place) => place.source)).toEqual(['tomtom']);

    tomtom = { status: 429 };
    photon = { body: { features: [photonFeature()] } };
    expect((await searchPlaces('ariana', 'fr')).map((place) => place.source)).toEqual(['photon']);
  });

  it('says tomtom for a street of TomTom and photon for the area Photon gives', async () => {
    tomtom = { body: reverseAnswer(street) };
    expect((await placeAt(36.8065, 10.1815, 'fr'))?.source).toBe('tomtom');

    tomtom = { body: { addresses: [] } };
    photon = { body: { features: [photonFeature({ name: 'Ezzahra', city: 'Ben Arous' })] } };
    expect(await placeAt(36.7468, 10.3046, 'fr')).toMatchObject({
      source: 'photon',
      approximate: true,
    });
  });
});

// ---- the position: the nearest places come first ----

const tunis = { latitude: 36.8065, longitude: 10.1815 };

// Places by name and by position: Kebili (far south), Béja (north-west), and two in Tunis.
const KEBILI = { lat: 33.7, lon: 8.97 };
const BEJA = { lat: 36.73, lon: 9.18 };
const LAC = { lat: 36.83, lon: 10.23 };
const MENZAH = { lat: 36.84, lon: 10.17 };

function tomtomStreets() {
  const at = (name: string, p: { lat: number; lon: number }) => ({
    type: 'Street',
    position: p,
    address: { countryCode: 'TN', streetName: name, municipality: name, countrySubdivision: name },
  });
  return {
    results: [at('Kebili', KEBILI), at('Beja', BEJA), at('Lac', LAC), at('Menzah', MENZAH)],
  };
}

function photonStreets() {
  const at = (name: string, p: { lat: number; lon: number }) =>
    photonFeature({ name, city: name, type: 'street' }, [p.lon, p.lat]);
  return {
    features: [at('Kebili', KEBILI), at('Beja', BEJA), at('Lac', LAC), at('Menzah', MENZAH)],
  };
}

const names = (places: { name: string }[]) => places.map((place) => place.name);

describe('searchPlaces with a position', () => {
  it('puts the towns and districts before the streets, each group nearest first', async () => {
    const street = (name: string, p: { lat: number; lon: number }) => ({
      type: 'Street',
      position: p,
      address: { countryCode: 'TN', streetName: name, municipality: 'Tunis' },
    });
    const area = (name: string, p: { lat: number; lon: number }) => ({
      type: 'Geography',
      position: p,
      address: { countryCode: 'TN', neighbourhood: name, municipality: 'Tunis' },
    });
    tomtom = {
      body: {
        results: [
          street('Rue Lac near', { lat: 36.81, lon: 10.18 }),
          area('Lac far', { lat: 36.9, lon: 10.3 }),
          street('Rue Lac nearer', { lat: 36.807, lon: 10.182 }),
          area('Lac close', { lat: 36.83, lon: 10.23 }),
        ],
      },
    };

    const places = await searchPlaces('lac', 'fr', tunis);

    // Both districts first (the close one before the far one), then the streets (nearest first).
    expect(names(places)).toEqual(['Lac close', 'Lac far', 'Rue Lac nearer', 'Rue Lac near']);
  });

  it('does the same with Photon (a district, a city) when it answers', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');
    photon = {
      body: {
        features: [
          photonFeature({ name: 'Rue Ennasr', type: 'street', city: 'Tunis' }, [10.18, 36.81]),
          photonFeature({ name: 'Riadh Ennasr', type: 'district', city: 'Ariana' }, [10.16, 36.87]),
        ],
      },
    };

    expect(names(await searchPlaces('ennasr', 'fr', tunis))).toEqual([
      'Riadh Ennasr',
      'Rue Ennasr',
    ]);
  });

  it('sends the position to TomTom as lat and lon, without a radius', async () => {
    tomtom = { body: tomtomStreets() };

    await searchPlaces('avenue de la liberté', 'fr', tunis);

    const url = tomtomUrl();
    expect(url.searchParams.get('lat')).toBe(String(tunis.latitude));
    expect(url.searchParams.get('lon')).toBe(String(tunis.longitude));
    expect(url.searchParams.has('radius')).toBe(false);
  });

  it('sends nothing about a position when there is none', async () => {
    tomtom = { body: tomtomStreets() };

    await searchPlaces('avenue de la liberté', 'fr');

    expect(tomtomUrl().searchParams.has('lat')).toBe(false);
    expect(tomtomUrl().searchParams.has('lon')).toBe(false);
  });

  it('puts the places near the position before Béja and Kebili (TomTom)', async () => {
    tomtom = { body: tomtomStreets() };

    expect(names(await searchPlaces('x', 'fr', tunis))).toEqual([
      'Menzah',
      'Lac',
      'Beja',
      'Kebili',
    ]);
  });

  it('keeps the order of the service when there is no position', async () => {
    tomtom = { body: tomtomStreets() };

    expect(names(await searchPlaces('x', 'fr'))).toEqual(['Kebili', 'Beja', 'Lac', 'Menzah']);
  });

  it('sends the position to Photon too, and sorts its answer (fallback)', async () => {
    tomtom = { status: 429 };
    photon = { body: photonStreets() };

    const places = await searchPlaces('x', 'fr', tunis);

    const url = new URL(String(photonCalls()[0][0]));
    expect(url.searchParams.get('lat')).toBe(String(tunis.latitude));
    expect(url.searchParams.get('lon')).toBe(String(tunis.longitude));
    expect(names(places)).toEqual(['Menzah', 'Lac', 'Beja', 'Kebili']);
  });

  it('sorts Photon too when TomTom is not set', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');
    photon = { body: photonStreets() };

    expect(names(await searchPlaces('x', 'fr', tunis))[0]).toBe('Menzah');
    expect(tomtomCalls()).toHaveLength(0);
  });

  it('keeps at most 8 places after the sort', async () => {
    const many = Array.from({ length: 10 }, (_, index) => ({
      type: 'Street',
      position: { lat: 36.8 + index / 100, lon: 10.2 },
      address: { countryCode: 'TN', streetName: `Rue ${index}`, municipality: 'Tunis' },
    }));
    tomtom = { body: { results: many } };

    const places = await searchPlaces('rue', 'fr', { latitude: 36.8, longitude: 10.2 });

    expect(places).toHaveLength(8);
    expect(places[0].name).toBe('Rue 0');
  });
});

// ---- the wait for a name ----

describe('the wait for a name', () => {
  it('gives each service 3 seconds, no more', async () => {
    const timeout = vi.spyOn(AbortSignal, 'timeout');
    tomtom = { status: 429 };
    photon = { body: { features: [photonFeature()] } };

    await placeAt(36.7531, 10.2189, 'fr');

    expect(PHOTON_TIMEOUT_MS).toBe(3000);
    expect(TOMTOM_TIMEOUT_MS).toBe(3000);
    expect(timeout.mock.calls.length).toBeGreaterThanOrEqual(2);
    expect(timeout.mock.calls.every(([ms]) => ms === 3000)).toBe(true);
    timeout.mockRestore();
  });

  it('asks Photon for the street and for the area together, not one after the other', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');
    const waiting: ((value: unknown) => void)[] = [];
    fetchMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          waiting.push(resolve);
        }),
    );

    const answer = placeAt(36.7531, 10.2189, 'fr');
    await Promise.resolve();
    await Promise.resolve();

    // Both lookups are already on their way while none has answered.
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const layers = fetchMock.mock.calls.map(([input]) =>
      new URL(String(input)).searchParams.getAll('layer').join(','),
    );
    expect(layers).toEqual(['house,street', 'locality,district,city']);

    const empty = { ok: true, status: 200, json: async () => ({ features: [] }) };
    for (const resolve of waiting) resolve(empty);
    expect(await answer).toBeNull();
  });

  it('answers the street even when the area lookup fails', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');
    const street = photonFeature(
      { name: 'Avenue de la République', type: 'street', city: 'Mégrine' },
      [10.2189, 36.7531],
    );
    fetchMock.mockImplementation((input: unknown) => {
      const layers = new URL(String(input)).searchParams.getAll('layer');
      return layers.includes('street')
        ? reply({ body: { features: [street] } })
        : reply({ error: new TypeError('fetch failed') });
    });

    const place = await placeAt(36.7531, 10.2189, 'fr');

    expect(place?.name).toBe('Avenue de la République');
  });

  it('gives the area when there is no street (one wait, not two)', async () => {
    vi.stubEnv('TOMTOM_API_KEY', '');
    const area = photonFeature(
      { name: 'Ezzahra', type: 'city', city: 'Ben Arous' },
      [10.3046, 36.7468],
    );
    fetchMock.mockImplementation((input: unknown) => {
      const layers = new URL(String(input)).searchParams.getAll('layer');
      return reply({ body: { features: layers.includes('street') ? [] : [area] } });
    });

    expect(await placeAt(36.7468, 10.3046, 'fr')).toMatchObject({
      name: 'Ezzahra',
      approximate: true,
    });
  });
});

describe('isPhotonFallback', () => {
  const place = (source: 'tomtom' | 'photon') => ({
    name: 'Lac',
    label: 'Lac, Tunis',
    latitude: 36.8,
    longitude: 10.2,
    kind: 'city',
    source,
  });

  it('is true for a Photon answer while TomTom is set', () => {
    expect(isPhotonFallback([place('photon')])).toBe(true);
  });

  it('is false for a TomTom answer, an empty answer, or when TomTom is not set', () => {
    expect(isPhotonFallback([place('tomtom')])).toBe(false);
    expect(isPhotonFallback([])).toBe(false);
    vi.stubEnv('TOMTOM_API_KEY', '');
    expect(isPhotonFallback([place('photon')])).toBe(false);
  });
});
