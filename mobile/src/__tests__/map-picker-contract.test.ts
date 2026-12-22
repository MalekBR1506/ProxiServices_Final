import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  QUERY_MAX,
  QUERY_MIN,
  parsePlaces,
  pickedFromResult,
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
    expect(picked).toEqual({ latitude: 36.7468, longitude: 10.3046, label: 'Ezzahra, Ben Arous' });
    expect(placeText(picked)).toBe('Ezzahra, Ben Arous');
  });

  it('shows an empty answer as no suggestion', () => {
    expect(parsePlaces({ results: [] })).toEqual([]);
  });
});

// The keys that MapPicker, RadiusSlider and the pick-address screen ask for. A key renamed in the code
// but not in the dictionaries (or the other way round) fails here.
const USED_KEYS = [
  'bookingAddress.back',
  'bookingAddress.button',
  'bookingAddress.confirm',
  'bookingAddress.handPosition',
  'bookingAddress.lead',
  'bookingAddress.title',
  'mapPicker.blocked',
  'mapPicker.chosen',
  'mapPicker.clear',
  'mapPicker.credit',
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
