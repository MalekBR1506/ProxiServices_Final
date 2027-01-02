import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  QUERY_MAX,
  QUERY_MIN,
  parsePlaces,
  parseDetectedPlace,
  pickedFromResult,
  placePath,
  placeText,
  searchPath,
} from '@/components/map-picker/picker';

// The picker and the server must agree: the limits of the search text, the shape of the answer of
// GET /api/geo/search (docs/api-contract.md, "Places"), and the texts the code asks for.

describe('the limits are the server ones', () => {
  // server/tests/validation/geo.test.ts asserts the same two numbers on the server side, so a change
  // on one side fails a test on the other.
  it('has the same shortest and longest search text as the server (2 and 100)', () => {
    expect(QUERY_MIN).toBe(2);
    expect(QUERY_MAX).toBe(100);
  });

  it('only sends the languages the server accepts', () => {
    for (const language of ['fr', 'en', 'ar']) {
      expect(searchPath('Ezzahra', language)).toContain(`language=${language}`);
    }
  });
});

describe('the answer of GET /api/geo/search', () => {
  const answer = {
    results: [
      {
        name: 'Ezzahra',
        label: 'Ezzahra, Ben Arous',
        latitude: 36.7468,
        longitude: 10.3046,
        kind: 'city',
      },
    ],
  };

  it('gives the picker everything it needs', () => {
    const [place] = parsePlaces(answer);
    expect(place).toEqual(answer.results[0]);
    const picked = pickedFromResult(place);
    // A town: its point is the middle of the area, so the pin must still go on the building.
    expect(picked).toEqual({
      latitude: 36.7468,
      longitude: 10.3046,
      label: 'Ezzahra, Ben Arous',
      coarse: true,
    });
    expect(placeText(picked)).toBe('Ezzahra, Ben Arous');
  });

  it('shows an empty answer as no suggestion', () => {
    expect(parsePlaces({ results: [] })).toEqual([]);
  });
});

describe('the answer of GET /api/geo/place', () => {
  const place = {
    name: 'Ezzahra',
    label: 'Ezzahra, Ben Arous',
    latitude: 36.7468,
    longitude: 10.3046,
    kind: 'city',
  };

  it('gives the place found under a pin', () => {
    expect(parseDetectedPlace({ place })).toEqual(place);
  });

  it('gives null when there is no place (the sea) or the answer is not the expected one', () => {
    expect(parseDetectedPlace({ place: null })).toBeNull();
    expect(parseDetectedPlace({})).toBeNull();
    expect(parseDetectedPlace(null)).toBeNull();
    expect(parseDetectedPlace({ place: { name: 'x' } })).toBeNull();
  });

  it('asks with the point rounded to 3 decimals and the language', () => {
    const point = { latitude: 36.74681234, longitude: 10.30459 };
    expect(placePath(point, 'fr')).toBe('/api/geo/place?lat=36.747&lng=10.305&language=fr');
    expect(placePath(point, 'ar')).toContain('language=ar');
  });
});

// The keys that MapPicker, RadiusSlider and the pick-address screen ask for. A key renamed in the code
// but not in the dictionaries (or the other way round) fails here.
const USED_KEYS = [
  'bookingAddress.back',
  'bookingAddress.button',
  'bookingAddress.chosen',
  'bookingAddress.details',
  'bookingAddress.detailsPlaceholder',
  'bookingAddress.locate',
  'bookingAddress.lead',
  'bookingAddress.title',
  'mapPicker.blocked',
  'mapPicker.clear',
  'mapPicker.credit',
  'mapPicker.creditTomtom',
  'mapPicker.approximate',
  'mapPicker.services',
  'mapPicker.mapType',
  'mapPicker.moveHint',
  'mapPicker.outside',
  'mapPicker.plan',
  'mapPicker.satellite',
  'mapPicker.useDisabled',
  'mapPicker.placePin',
  'mapPicker.openSettings',
  'mapPicker.chosenPlace',
  'mapPicker.detecting',
  'mapPicker.denied',
  'mapPicker.failed',
  'mapPicker.hint',
  'mapPicker.locating',
  'mapPicker.map',
  'mapPicker.myPosition',
  'mapPicker.noResults',
  'mapPicker.pin',
  'mapPicker.radiusLabel',
  'mapPicker.radiusLess',
  'mapPicker.radiusMore',
  'mapPicker.radiusValue',
  'mapPicker.searchFailed',
  'mapPicker.searchLabel',
  'mapPicker.searchPlaceholder',
  'mapPicker.searching',
  'mapPicker.suggestions',
];

describe('the texts of the picker and of the booking address', () => {
  const has = (dictionary: unknown, key: string) => {
    const [group, name] = key.split('.');
    const value = (dictionary as Record<string, Record<string, unknown>>)[group]?.[name];
    return typeof value === 'string' && value !== '';
  };

  it.each([
    ['fr', fr],
    ['en', en],
    ['ar', ar],
  ])('has every key used by the code in %s', (_name, dictionary) => {
    const missing = USED_KEYS.filter((key) => !has(dictionary, key));
    expect(missing).toEqual([]);
  });

  it('has no text in the dictionaries that the code does not use', () => {
    const written = ['mapPicker', 'bookingAddress'].flatMap((group) =>
      Object.keys((fr as Record<string, Record<string, unknown>>)[group]).map(
        (name) => `${group}.${name}`,
      ),
    );
    expect(written.filter((key) => !USED_KEYS.includes(key))).toEqual([]);
  });
});
