import { addressFromPlace, pickedAddressToApply, pickedParams } from '@/components/booking/address';
import { ADDRESS_MAX } from '@/components/booking/form';

const hand = (coordinates: string) => `Position sur la carte : ${coordinates}`;

describe('addressFromPlace', () => {
  it('gives the label of a suggestion', () => {
    const place = { latitude: 36.8782, longitude: 10.3247, label: 'La Marsa, Tunis' };
    expect(addressFromPlace(place, hand)).toBe('La Marsa, Tunis');
  });

  it('gives the coordinates of a pin placed by hand, with the text in front', () => {
    const place = { latitude: 36.8, longitude: 10.18, label: null };
    expect(addressFromPlace(place, hand)).toBe('Position sur la carte : 36.80000, 10.18000');
  });

  it('never goes over the 191 characters of the address column', () => {
    const place = { latitude: 36.8, longitude: 10.18, label: 'x'.repeat(300) };
    expect(addressFromPlace(place, hand)).toHaveLength(ADDRESS_MAX);
  });

  it('keeps Arabic text as it is', () => {
    const place = { latitude: 36.87, longitude: 10.32, label: 'المرسى، تونس' };
    expect(addressFromPlace(place, hand)).toBe('المرسى، تونس');
  });
});

describe('the address that comes back from the map', () => {
  it('carries the text and the moment in the route params', () => {
    expect(pickedParams('La Marsa', 1234)).toEqual({ pickedAddress: 'La Marsa', pickedAt: '1234' });
  });

  it('is applied once', () => {
    expect(pickedAddressToApply('La Marsa', '1234', '')).toBe('La Marsa');
    expect(pickedAddressToApply('La Marsa', '1234', '1234')).toBeNull();
  });

  it('is applied again when the same text is picked a second time', () => {
    expect(pickedAddressToApply('La Marsa', '9999', '1234')).toBe('La Marsa');
  });

  it('is ignored when there is nothing, so the typed address stays', () => {
    expect(pickedAddressToApply('', '', '')).toBeNull();
    expect(pickedAddressToApply('   ', '12', '')).toBeNull();
    expect(pickedAddressToApply('La Marsa', '', '')).toBeNull();
  });
});
