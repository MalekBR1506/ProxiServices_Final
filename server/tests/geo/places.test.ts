import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_RESULTS, PlaceSearchError, placeAt, searchPlaces } from '@/lib/geo/places';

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

// These tests are about Photon: TomTom is switched off, whatever the shell has.
beforeEach(() => {
  vi.stubEnv('TOMTOM_API_KEY', '');
});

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
        source: 'photon',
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

describe('placeAt', () => {
  // The first answer is for the street and house layers, the second one for the areas.
  const twice = (streets: unknown[], areas: unknown[]) =>
    fetchMock
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ features: streets }) })
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ features: areas }) });

  const house = (over: Record<string, unknown> = {}, coordinates: unknown = [10.3046, 36.7468]) =>
    feature(
      {
        name: "l'épicerie de Salih",
        street: 'Avenue Farhat Hached',
        city: 'Mégrine',
        state: 'Gouvernorat Ben Arous',
        type: 'house',
        ...over,
      },
      coordinates,
    );

  it('asks the street and house layers first, in the language, from the reverse address', async () => {
    answer([house()]);

    await placeAt(36.7468, 10.3046, 'en');

    const url = askedUrl();
    expect(url.origin + url.pathname).toBe('https://photon.komoot.io/reverse');
    expect(url.searchParams.get('lat')).toBe('36.7468');
    expect(url.searchParams.get('lon')).toBe('10.3046');
    expect(url.searchParams.get('lang')).toBe('en');
    expect(url.searchParams.getAll('layer')).toEqual(['house', 'street']);
  });

  it('gives the street first, then the town and the governorate', async () => {
    answer([house()]);

    expect(await placeAt(36.7468, 10.3046)).toEqual({
      name: 'Avenue Farhat Hached',
      label: 'Avenue Farhat Hached, Mégrine, Ben Arous',
      latitude: 36.7468,
      longitude: 10.3046,
      kind: 'house',
      source: 'photon',
      approximate: false,
    });
  });

  it('adds the house number, and names a street by its name', async () => {
    answer([house({ housenumber: '12' })]);
    expect((await placeAt(36.7468, 10.3046))?.label).toBe(
      '12 Avenue Farhat Hached, Mégrine, Ben Arous',
    );
    answer([house({ type: 'street', name: 'Rue de la Liberté', street: undefined })]);
    expect((await placeAt(36.7468, 10.3046))?.label).toBe('Rue de la Liberté, Mégrine, Ben Arous');
  });

  it('leaves out the Arabic parts for French and English, and the Latin ones for Arabic', async () => {
    answer([house({ city: 'الزهراء', district: 'Cité El Habib' })]);
    expect((await placeAt(36.7468, 10.3046, 'fr'))?.label).toBe(
      'Avenue Farhat Hached, Cité El Habib, Ben Arous',
    );

    answer([
      house({
        street: 'نهج الزين بن عاشور',
        city: 'المرسى',
        state: 'ولاية تونس',
        district: undefined,
      }),
    ]);
    expect((await placeAt(36.7468, 10.3046, 'ar'))?.label).toBe(
      'نهج الزين بن عاشور، المرسى، ولاية تونس',
    );
  });

  it('asks the areas when the nearest street is more than 150 m away, and says it is approximate', async () => {
    twice(
      [house({}, [10.3146, 36.7468])],
      [feature({ name: 'Ezzahra', city: 'الزهراء', state: 'Gouvernorat Ben Arous', type: 'city' })],
    );

    const place = await placeAt(36.7468, 10.3046);

    expect(place?.label).toBe('Ezzahra, Ben Arous');
    expect(place?.approximate).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new URL(String(fetchMock.mock.calls[1][0])).searchParams.getAll('layer')).toEqual([
      'locality',
      'district',
      'city',
    ]);
  });

  it('asks the areas when the street is only in another script than the language', async () => {
    twice(
      [house({ street: 'نهج الزين بن عاشور' })],
      [feature({ name: 'La Marsa', state: 'Gouvernorat Tunis', type: 'district' })],
    );

    const place = await placeAt(36.7468, 10.3046, 'fr');

    expect(place?.label).toBe('La Marsa, Tunis');
    expect(place?.approximate).toBe(true);
  });

  it('gives no name when the only area is in Arabic script under a French or English screen', async () => {
    twice([], [feature({ name: 'بحيرة تونس', state: 'ولاية تونس', type: 'city' })]);

    expect(await placeAt(36.8, 10.25, 'en')).toBeNull();
  });

  it('keeps an Arabic area for an Arabic screen', async () => {
    twice([], [feature({ name: 'بحيرة تونس', state: 'ولاية تونس', type: 'city' })]);

    expect((await placeAt(36.8, 10.25, 'ar'))?.approximate).toBe(true);
  });

  it('sends no `lang` for Arabic, and only the name of the app', async () => {
    answer([house()]);

    await placeAt(36.8, 10.18, 'ar');

    expect(askedUrl().searchParams.has('lang')).toBe(false);
    expect(fetchMock.mock.calls[0][1].headers).toEqual({
      Accept: 'application/json',
      'User-Agent': 'ProxiService/1.0',
    });
  });

  it('can use another server with PHOTON_URL, with or without the last slash', async () => {
    vi.stubEnv('PHOTON_URL', 'https://photon.example.tn/api');
    answer([house()]);

    await placeAt(36.7468, 10.3046);

    expect(askedUrl().href.startsWith('https://photon.example.tn/reverse?')).toBe(true);
  });

  it('gives null when nothing is found (the sea), or only places outside Tunisia', async () => {
    twice([], []);
    expect(await placeAt(37.2, 11)).toBeNull();
    answer([feature({ countrycode: 'DZ' })]);
    expect(await placeAt(36.7, 3)).toBeNull();
  });

  it('throws PlaceSearchError when the service fails or answers something else', async () => {
    answer([], 503);
    await expect(placeAt(36.8, 10.18)).rejects.toBeInstanceOf(PlaceSearchError);
    fetchMock.mockRejectedValue(new Error('offline'));
    await expect(placeAt(36.8, 10.18)).rejects.toBeInstanceOf(PlaceSearchError);
    fetchMock.mockResolvedValue({ ok: true, status: 200, json: async () => ({}) });
    await expect(placeAt(36.8, 10.18)).rejects.toBeInstanceOf(PlaceSearchError);
  });
});

describe('the label of a search result', () => {
  it('writes a name that Photon also gives as a town once, with or without the accent', async () => {
    answer([feature({ name: 'Megrine', city: 'Mégrine', state: 'Gouvernorat Ben Arous' })]);
    expect((await searchPlaces('Megrine'))[0].label).toBe('Megrine, Ben Arous');
  });

  it('keeps one script: no Arabic in French, no Latin in Arabic', async () => {
    answer([
      feature({
        name: 'Megrine',
        street: 'شارع المحطة',
        city: 'Mégrine',
        state: 'Gouvernorat Ben Arous',
      }),
    ]);
    expect((await searchPlaces('Megrine', 'fr'))[0].label).toBe('Megrine, Ben Arous');

    answer([
      feature({ name: 'مقرين', street: 'شارع المحطة', city: 'Mégrine', state: 'ولاية بن عروس' }),
    ]);
    expect((await searchPlaces('مقرين', 'ar'))[0].label).toBe('مقرين، شارع المحطة، ولاية بن عروس');
  });
});
