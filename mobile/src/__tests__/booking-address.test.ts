import { composeAddress, pickedAddressToApply, pickedParams } from '@/components/booking/address';
import { ADDRESS_MAX, validateBooking } from '@/components/booking/form';

describe('composeAddress', () => {
  it('is the place alone when there are no details', () => {
    expect(composeAddress('Avenue Farhat Hached, Mégrine, Ben Arous', '')).toBe(
      'Avenue Farhat Hached, Mégrine, Ben Arous',
    );
    expect(composeAddress('  La Marsa, Tunis ', '   ')).toBe('La Marsa, Tunis');
  });

  it('adds the details after the place', () => {
    expect(composeAddress('La Marsa, Tunis', ' 2e étage, porte B ')).toBe(
      'La Marsa, Tunis — 2e étage, porte B',
    );
  });

  it('is empty while no place is chosen: the details alone are not an address', () => {
    expect(composeAddress('', '2e étage')).toBe('');
    expect(composeAddress('   ', '2e étage')).toBe('');
  });

  it('never goes over the 191 characters of the address column, and keeps the place first', () => {
    const place = 'La Marsa, Tunis';
    const address = composeAddress(place, 'x'.repeat(300));
    expect(address).toHaveLength(ADDRESS_MAX);
    expect(address.startsWith(`${place} — `)).toBe(true);
    expect(composeAddress('y'.repeat(300), 'details')).toHaveLength(ADDRESS_MAX);
  });

  it('keeps Arabic text as it is', () => {
    expect(composeAddress('المرسى، ولاية تونس', 'الطابق الثاني')).toBe(
      'المرسى، ولاية تونس — الطابق الثاني',
    );
  });

  it('makes a draft that has no place fail as "required", and one with a place pass', () => {
    const now = new Date('2026-12-20T08:00:00Z');
    const draft = (address: string) => ({
      serviceId: null,
      day: '2026-12-24',
      time: { hours: 10, minutes: 0 },
      address,
      description: 'Une fuite sous l’évier',
    });
    expect(validateBooking(draft(composeAddress('', 'étage 2')), now).address).toBe('required');
    expect(
      validateBooking(draft(composeAddress('La Marsa, Tunis', '')), now).address,
    ).toBeUndefined();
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

  it('is ignored when there is nothing, so the place already chosen stays', () => {
    expect(pickedAddressToApply('', '', '')).toBeNull();
    expect(pickedAddressToApply('   ', '12', '')).toBeNull();
    expect(pickedAddressToApply('La Marsa', '', '')).toBeNull();
  });
});
