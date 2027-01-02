import {
  QUERY_MAX,
  RADIUS_DEFAULT_KM,
  RADIUS_MAX_KM,
  RADIUS_MIN_KM,
  circlePoints,
  clampRadius,
  emptyPin,
  fractionFromRadius,
  isCoarseKind,
  isQueryReady,
  isUsablePlace,
  needsPinOnBuilding,
  namedPin,
  parsePlaces,
  pickedFromPoint,
  pickedFromResult,
  placeLines,
  placeText,
  radiusFromFraction,
  radiusMeters,
  regionForRadius,
  searchPath,
  withAlpha,
} from '@/components/map-picker/picker';

const marsa = {
  name: 'La Marsa',
  label: 'La Marsa, Tunis',
  latitude: 36.8782,
  longitude: 10.3247,
  kind: 'city',
};

describe('the search request', () => {
  it('needs 2 to 100 characters once trimmed', () => {
    expect(isQueryReady('a')).toBe(false);
    expect(isQueryReady('  a ')).toBe(false);
    expect(isQueryReady('La')).toBe(true);
    expect(isQueryReady('x'.repeat(QUERY_MAX))).toBe(true);
    expect(isQueryReady('x'.repeat(QUERY_MAX + 1))).toBe(false);
  });

  it('builds the path of GET /api/geo/search with the language', () => {
    expect(searchPath(' La Marsa ', 'fr')).toBe('/api/geo/search?q=La%20Marsa&language=fr');
    expect(searchPath('المرسى', 'ar')).toBe(
      `/api/geo/search?q=${encodeURIComponent('المرسى')}&language=ar`,
    );
  });

  it('has no path while the text is too short', () => {
    expect(searchPath('a', 'fr')).toBeNull();
    expect(searchPath('', 'en')).toBeNull();
  });
});

describe('parsePlaces', () => {
  it('reads the results of the answer', () => {
    expect(parsePlaces({ results: [marsa] })).toEqual([marsa]);
  });

  it('drops anything that is not a place', () => {
    const bad = { name: 'x', label: 'x', latitude: 'a', longitude: 1, kind: 'city' };
    const infinite = { ...marsa, latitude: Infinity };
    expect(parsePlaces({ results: [bad, null, 3, infinite, marsa] })).toEqual([marsa]);
  });

  it('gives an empty list for any other answer', () => {
    expect(parsePlaces(null)).toEqual([]);
    expect(parsePlaces('x')).toEqual([]);
    expect(parsePlaces({})).toEqual([]);
    expect(parsePlaces({ results: 'x' })).toEqual([]);
  });
});

describe('the chosen place', () => {
  it('keeps the label of a suggestion and rounds the coordinates', () => {
    const place = pickedFromResult({ ...marsa, latitude: 36.87820049, longitude: 10.32469951 });
    expect(place).toEqual({
      latitude: 36.8782,
      longitude: 10.3247,
      label: 'La Marsa, Tunis',
      // "La Marsa" is a town: the pin must still go on the building.
      coarse: true,
    });
    expect(placeText(place)).toBe('La Marsa, Tunis');
  });

  it('has no label for a pin placed by hand, so the text is the coordinates', () => {
    const place = pickedFromPoint({ latitude: 36.8, longitude: 10.18 });
    expect(place.label).toBeNull();
    expect(placeText(place)).toBe('36.80000, 10.18000');
  });
});

describe('the radius', () => {
  it('stays between 3 and 50 km, in whole km', () => {
    expect(RADIUS_MIN_KM).toBe(3);
    expect(RADIUS_DEFAULT_KM).toBe(10);
    expect(clampRadius(0)).toBe(RADIUS_MIN_KM);
    expect(clampRadius(2)).toBe(3);
    expect(clampRadius(-5)).toBe(RADIUS_MIN_KM);
    expect(clampRadius(51)).toBe(RADIUS_MAX_KM);
    expect(clampRadius(12.6)).toBe(13);
    expect(clampRadius(Number.NaN)).toBe(RADIUS_DEFAULT_KM);
  });

  it('turns a position on the track into a radius', () => {
    expect(radiusFromFraction(0, false)).toBe(3);
    expect(radiusFromFraction(1, false)).toBe(50);
    expect(radiusFromFraction(0.5, false)).toBe(27);
    expect(radiusFromFraction(-1, false)).toBe(3);
    expect(radiusFromFraction(2, false)).toBe(50);
    expect(radiusFromFraction(Number.NaN, false)).toBe(3);
  });

  it('mirrors the track in Arabic: the smallest radius is at the right edge', () => {
    expect(radiusFromFraction(1, true)).toBe(3);
    expect(radiusFromFraction(0, true)).toBe(50);
  });

  it('puts the thumb back where the radius is', () => {
    expect(fractionFromRadius(3)).toBe(0);
    expect(fractionFromRadius(50)).toBe(1);
    for (const km of [3, 7, 26, 50]) {
      expect(radiusFromFraction(fractionFromRadius(km), false)).toBe(km);
    }
  });

  it('gives the circle in metres', () => {
    expect(radiusMeters(10)).toBe(10_000);
    expect(radiusMeters(99)).toBe(50_000);
  });

  it('zooms the map to show the whole circle', () => {
    const near = regionForRadius({ latitude: 36.8, longitude: 10.18 }, 3);
    const far = regionForRadius({ latitude: 36.8, longitude: 10.18 }, 50);
    expect(near.latitude).toBe(36.8);
    expect(far.latitudeDelta).toBeGreaterThan(near.latitudeDelta);
    // 50 km each side is a bit less than one degree of latitude each side.
    expect(far.latitudeDelta).toBeGreaterThan((50 * 2) / 111);
  });
});

describe('withAlpha', () => {
  it('adds the opacity to a #RRGGBB colour', () => {
    expect(withAlpha('#5F6B3A', 1)).toBe('#5F6B3Aff');
    expect(withAlpha('#5F6B3A', 0)).toBe('#5F6B3A00');
    expect(withAlpha('#5F6B3A', 0.18)).toBe('#5F6B3A2e');
  });

  it('leaves any other colour as it is', () => {
    expect(withAlpha('rgba(0,0,0,1)', 0.5)).toBe('rgba(0,0,0,1)');
  });
});

describe('the circle of the radius', () => {
  const centre = { latitude: 36.8, longitude: 10.18 };

  it('is a closed ring of points all at the radius from the centre', () => {
    const points = circlePoints(centre, 10);
    expect(points).toHaveLength(72);
    for (const point of points) {
      const north = (point.latitude - centre.latitude) * 111;
      const east = (point.longitude - centre.longitude) * 111 * Math.cos((36.8 * Math.PI) / 180);
      expect(Math.hypot(north, east)).toBeCloseTo(10, 1);
    }
  });

  it('follows the radius, kept between 3 and 50 km', () => {
    const widest = (km: number) =>
      Math.max(...circlePoints(centre, km).map((point) => point.latitude)) - centre.latitude;
    expect(widest(20)).toBeGreaterThan(widest(10));
    expect(widest(1)).toBeCloseTo(widest(3), 6);
    expect(widest(80)).toBeCloseTo(widest(50), 6);
  });
});

describe('the place under a pin placed by hand', () => {
  const pin = { latitude: 36.74684, longitude: 10.30462 };

  it('takes the name, and says when only the area is named', () => {
    const found = {
      name: 'Ezzahra',
      label: 'Ezzahra, Ben Arous',
      latitude: 36.74,
      longitude: 10.3,
      kind: 'city',
    };
    expect(namedPin(pin, found)).toEqual({
      latitude: 36.74684,
      longitude: 10.30462,
      label: 'Ezzahra, Ben Arous',
      approximate: false,
    });
    expect(namedPin(pin, { ...found, approximate: true }).approximate).toBe(true);
  });

  it('is not usable as an address while it has no name, or when nothing is there (the sea)', () => {
    expect(isUsablePlace(null)).toBe(false);
    expect(isUsablePlace({ ...pin, label: null })).toBe(false);
    expect(isUsablePlace(emptyPin(pin))).toBe(false);
    expect(emptyPin(pin)).toMatchObject({ label: null, none: true });
  });

  it('is usable with a name, from a suggestion or from the server', () => {
    expect(isUsablePlace({ ...pin, label: 'La Marsa, Tunis' })).toBe(true);
  });

  it('is not usable when only the area around the pin is named (a pin in a lake)', () => {
    expect(isUsablePlace({ ...pin, label: 'La Marsa, Tunis', approximate: true })).toBe(false);
  });
});

describe('a district or a town (the pin must go on the building)', () => {
  const lac = {
    ...marsa,
    name: 'Les Berges du Lac 2',
    label: 'Les Berges du Lac 2, Tunis',
    kind: 'district',
  };
  const street = { ...marsa, name: 'Rue 8', label: 'Rue 8, La Marsa', kind: 'street' };

  it('knows the kinds that name a whole area', () => {
    for (const kind of ['district', 'city', 'locality', 'suburb', 'town', 'state', ' District ']) {
      expect(isCoarseKind(kind)).toBe(true);
    }
    for (const kind of ['house', 'street', 'other', '']) expect(isCoarseKind(kind)).toBe(false);
  });

  it('knows the TomTom kinds: a Geography is an area, a street, a poi or an address is not', () => {
    for (const kind of ['geography', 'Geography', 'municipalitysubdivision', 'postalcodearea']) {
      expect(isCoarseKind(kind)).toBe(true);
    }
    for (const kind of ['street', 'poi', 'point address', 'address range', 'cross street']) {
      expect(isCoarseKind(kind)).toBe(false);
    }
    const tomtomLac = { ...lac, kind: 'geography', source: 'tomtom' as const };
    expect(pickedFromResult(tomtomLac)).toMatchObject({ coarse: true, source: 'tomtom' });
    expect(needsPinOnBuilding(pickedFromResult(tomtomLac))).toBe(true);
  });

  it('marks the suggestion of a district as coarse, and not the one of a street', () => {
    expect(pickedFromResult(lac)).toMatchObject({
      label: 'Les Berges du Lac 2, Tunis',
      coarse: true,
    });
    expect(pickedFromResult(street).coarse).toBeUndefined();
  });

  it('is not usable as an address until the pin is placed by hand', () => {
    const coarse = pickedFromResult(lac);
    expect(isUsablePlace(coarse)).toBe(false);
    expect(needsPinOnBuilding(coarse)).toBe(true);
    // The pin the user places has no coarse mark: its own name comes from the server.
    expect(needsPinOnBuilding(pickedFromPoint(coarse))).toBe(false);
    expect(isUsablePlace(pickedFromResult(street))).toBe(true);
    expect(needsPinOnBuilding(null)).toBe(false);
    expect(needsPinOnBuilding(emptyPin(coarse))).toBe(false);
  });
});

describe('placeLines', () => {
  it('puts the street on the first line and the town below', () => {
    expect(placeLines('Avenue Farhat Hached, Mégrine, Ben Arous')).toEqual({
      first: 'Avenue Farhat Hached',
      second: 'Mégrine, Ben Arous',
    });
  });

  it('has only a first line when there is no comma', () => {
    expect(placeLines(' La Marsa ')).toEqual({ first: 'La Marsa', second: '' });
  });
});
