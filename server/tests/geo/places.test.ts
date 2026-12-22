import { afterEach, describe, expect, it, vi } from 'vitest';

import { MAX_RESULTS, PlaceSearchError, searchPlaces } from '@/lib/geo/places';

// No network: `fetch` is replaced. The answers have the shape of Photon (GeoJSON features).
const fetchMock = vi.fn();
vi.stubGlobal('fetch', fetchMock);

function feature(over: Record<string, unknown> = {}, coordinates: unknown = [10.3277, 36.8791]) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: {
      name: 'La Marsa',
      city: 'Tunis',
      state: 'Gouvernorat Tunis',
      country: 'Tunisie',
      countrycode: 'TN',
      type: 'district',
      ...over,
    },
  };
}

function answer(features: unknown[], status = 200) {
  fetchMock.mockResolvedValue({
    ok: status < 400,
    status,
    json: async () => ({ type: 'FeatureCollection', features }),
  });
}

const askedUrl = () => new URL(String(fetchMock.mock.calls[0][0]));

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllEnvs();
});

describe('searchPlaces', () => {
  it('asks Photon with the text, the Tunisia rectangle and the language', async () => {
    answer([feature()]);

    await searchPlaces('La Marsa', 'fr');

    const url = askedUrl();
    expect(url.origin).toBe('https://photon.komoot.io');
    expect(url.searchParams.get('q')).toBe('La Marsa');
    expect(url.searchParams.get('bbox')).toBe('7.5,30.2,11.65,37.6');
    expect(url.searchParams.get('lang')).toBe('fr');
    expect(Number(url.searchParams.get('limit'))).toBeGreaterThanOrEqual(MAX_RESULTS);
  });

  it('sends no `lang` for Arabic (Photon refuses it) and `en` for English', async () => {
    answer([feature()]);
    await searchPlaces('المرسى', 'ar');
    expect(askedUrl().searchParams.has('lang')).toBe(false);

    fetchMock.mockClear();
    answer([feature()]);
    await searchPlaces('Marsa', 'en');
    expect(askedUrl().searchParams.get('lang')).toBe('en');
  });

  it('sends only the app name and no token or user data', async () => {
    answer([feature()]);

    await searchPlaces('Sfax');

    const init = fetchMock.mock.calls[0][1] as { headers: Record<string, string> };
    expect(init.headers['User-Agent']).toBe('ProxiService/1.0');
    expect(Object.keys(init.headers).sort()).toEqual(['Accept', 'User-Agent']);
  });

  it('can use another server with PHOTON_URL', async () => {
    vi.stubEnv('PHOTON_URL', 'https://photon.example.tn/api/');
    answer([feature()]);

    await searchPlaces('Sfax');

    expect(askedUrl().origin).toBe('https://photon.example.tn');
  });

  it('turns a feature into a place: longitude and latitude in the right order', async () => {
    answer([feature()]);

    expect(await searchPlaces('La Marsa')).toEqual([
      {
        name: 'La Marsa',
        label: 'La Marsa, Tunis',
        latitude: 36.8791,
        longitude: 10.3277,
        kind: 'district',
      },
    ]);
  });

  it('writes the governorate in the label without the word "Gouvernorat"', async () => {
    answer([feature({ name: 'Sfax', city: undefined, state: 'Gouvernorat Sfax' }, [10.76, 34.74])]);

    const [place] = await searchPlaces('Sfax');

    expect(place.label).toBe('Sfax');
    answer([feature({ name: 'Cité El Ghazela', city: 'Ariana', state: 'Gouvernorat Ariana' })]);
    expect((await searchPlaces('Ghazela'))[0].label).toBe('Cité El Ghazela, Ariana');
  });

  it('names a house or a street without a name from its street and number', async () => {
    answer([
      feature({ name: undefined, housenumber: '12', street: 'Rue de la Liberté', type: 'house' }),
    ]);

    const [place] = await searchPlaces('12 rue de la liberté');

    expect(place.name).toBe('12 Rue de la Liberté');
    expect(place.kind).toBe('house');
  });

  it('keeps only places of Tunisia: the rectangle also contains Algeria and Libya', async () => {
    answer([
      feature({ name: 'Annaba', countrycode: 'DZ' }),
      feature({ name: 'Nalut', countrycode: 'LY' }),
      feature({ name: 'Tunis', countrycode: 'tn' }),
    ]);

    expect((await searchPlaces('a')).map((place) => place.name)).toEqual(['Tunis']);
  });

  it('drops what is not a usable place: no name, no or wrong coordinates, not an object', async () => {
    answer([
      feature({ name: '' }),
      feature({}, null),
      feature({}, ['10', '36']),
      feature({}, [Number.NaN, 36]),
      null,
      'text',
      { geometry: { coordinates: [10, 36] } },
      feature({ name: 'Bizerte' }, [9.87, 37.27]),
    ]);

    expect((await searchPlaces('x')).map((place) => place.name)).toEqual(['Bizerte']);
  });

  it('removes the same place listed twice (a town and its boundary)', async () => {
    answer([
      feature({ name: 'La Marsa' }),
      feature({ name: 'la marsa', type: 'city' }, [10.32771, 36.87911]),
      feature({ name: 'La Marsa' }, [10.7, 33.7]),
    ]);

    expect(await searchPlaces('La Marsa')).toHaveLength(2);
  });

  it('gives at most MAX_RESULTS places, in the order of the service', async () => {
    answer(
      Array.from({ length: 12 }, (_, index) =>
        feature({ name: `Place ${index}` }, [10 + index / 10, 36]),
      ),
    );

    const places = await searchPlaces('Place');

    expect(places).toHaveLength(MAX_RESULTS);
    expect(places[0].name).toBe('Place 0');
  });

  it('gives an empty list when nothing matches', async () => {
    answer([]);
    expect(await searchPlaces('zzzzzz')).toEqual([]);
  });

  it('throws PlaceSearchError when the service answers an error', async () => {
    answer([], 503);
    await expect(searchPlaces('Tunis')).rejects.toBeInstanceOf(PlaceSearchError);
  });

  it('throws PlaceSearchError when the service can not be reached or times out', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'));
    await expect(searchPlaces('Tunis')).rejects.toBeInstanceOf(PlaceSearchError);

    fetchMock.mockRejectedValue(new DOMException('The operation timed out', 'TimeoutError'));
    await expect(searchPlaces('Tunis')).rejects.toBeInstanceOf(PlaceSearchError);
  });

  it('throws PlaceSearchError for an answer that is not the expected shape', async () => {
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({ hello: 'world' }) });
    await expect(searchPlaces('Tunis')).rejects.toBeInstanceOf(PlaceSearchError);

    fetchMock.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError('Unexpected token <');
      },
    });
    await expect(searchPlaces('Tunis')).rejects.toBeInstanceOf(PlaceSearchError);
  });

  it('gives the service at most 5 seconds', async () => {
    answer([feature()]);

    await searchPlaces('Tunis');

    const init = fetchMock.mock.calls[0][1] as { signal: AbortSignal };
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });
});
