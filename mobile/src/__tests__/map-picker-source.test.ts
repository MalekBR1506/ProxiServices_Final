import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  creditKey,
  searchPath,
  namedPin,
  pickedFromResult,
  type PlaceResult,
} from '@/components/map-picker/picker';

const place: PlaceResult = {
  name: 'La Marsa',
  label: 'La Marsa, Tunis',
  latitude: 36.8782,
  longitude: 10.3247,
  kind: 'city',
};

describe('the credit of the place service', () => {
  it('is TomTom for TomTom and OpenStreetMap for Photon', () => {
    expect(creditKey('tomtom')).toBe('mapPicker.creditTomtom');
    expect(creditKey('photon')).toBe('mapPicker.credit');
  });

  it('shows nothing before any answer', () => {
    expect(creditKey(null)).toBeNull();
    expect(creditKey(undefined)).toBeNull();
  });

  it('is kept by a suggestion that is chosen and by a pin that got its name', () => {
    expect(pickedFromResult({ ...place, source: 'tomtom' }).source).toBe('tomtom');
    expect(
      namedPin({ latitude: 36.8, longitude: 10.3 }, { ...place, source: 'photon' }).source,
    ).toBe('photon');
  });

  it('ignores a source that is not known, or an older server that sends none', () => {
    const unknown = { ...place, source: 'other' } as unknown as PlaceResult;
    expect(pickedFromResult(unknown).source).toBeUndefined();
    expect(pickedFromResult(place).source).toBeUndefined();
  });

  it('has its text in French, English and Arabic', () => {
    for (const dictionary of [fr, en, ar]) {
      expect(dictionary.mapPicker.creditTomtom).toBe('© TomTom');
      expect(dictionary.mapPicker.credit).toBe('© OpenStreetMap contributors');
    }
  });
});

describe('the search request with a position', () => {
  it('sends where the person is looking, rounded to 2 decimals', () => {
    expect(searchPath('Lac 2', 'fr', { latitude: 36.806512, longitude: 10.181499 })).toBe(
      '/api/geo/search?q=Lac%202&language=fr&lat=36.81&lng=10.18',
    );
  });

  it('sends no position without a pin', () => {
    expect(searchPath('Lac 2', 'fr')).toBe('/api/geo/search?q=Lac%202&language=fr');
    expect(searchPath('Lac 2', 'fr', null)).toBe('/api/geo/search?q=Lac%202&language=fr');
  });

  it('still needs 2 characters', () => {
    expect(searchPath('a', 'fr', { latitude: 36.8, longitude: 10.2 })).toBeNull();
  });
});
