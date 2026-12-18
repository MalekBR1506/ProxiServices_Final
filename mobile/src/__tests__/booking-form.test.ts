import {
  firstParam,
  initialServiceId,
  scheduledAt,
  validateBooking,
  type BookingDraft,
} from '@/components/booking/form';
import {
  bookingStringsByLocale,
  errorText,
  formatDay,
  formatTime,
} from '@/components/booking/strings';

const now = new Date(2026, 11, 18, 12, 0);
const valid: BookingDraft = {
  serviceId: null,
  day: new Date(2026, 11, 20),
  time: { hours: 9, minutes: 30 },
  address: 'Rue de la République, Ben Arous',
  description: 'Fuite au chauffe-eau.',
};

describe('scheduledAt', () => {
  it('puts the day and the time together in the clock of the phone', () => {
    expect(scheduledAt(new Date(2026, 11, 20, 23, 59), { hours: 9, minutes: 30 })).toEqual(
      new Date(2026, 11, 20, 9, 30),
    );
    expect(scheduledAt(null, { hours: 9, minutes: 30 })).toBeNull();
    expect(scheduledAt(new Date(), null)).toBeNull();
  });
});

describe('validateBooking', () => {
  it('accepts a complete draft, with no service too', () => {
    expect(validateBooking(valid, now)).toEqual({});
  });

  it('asks for every missing field', () => {
    const empty = { serviceId: null, day: null, time: null, address: ' ', description: '' };
    expect(validateBooking(empty, now)).toEqual({
      day: 'required',
      time: 'required',
      address: 'required',
      description: 'required',
    });
  });

  it('refuses a moment that is not in the future', () => {
    const today = { ...valid, day: new Date(2026, 11, 18) };
    expect(validateBooking({ ...today, time: { hours: 12, minutes: 0 } }, now).time).toBe('past');
    expect(validateBooking({ ...today, time: { hours: 12, minutes: 1 } }, now)).toEqual({});
  });

  // The limits of the server: address 5 to 191, description 10 to 1000, after trimming.
  it.each([
    ['address', 'abcd', 'tooShort'],
    ['address', 'abcde', undefined],
    ['address', 'a'.repeat(191), undefined],
    ['address', 'a'.repeat(192), 'tooLong'],
    ['description', '  123456789  ', 'tooShort'],
    ['description', '1234567890', undefined],
    ['description', 'a'.repeat(1000), undefined],
    ['description', 'a'.repeat(1001), 'tooLong'],
  ] as const)('checks the length of %s (%#)', (field, value, error) => {
    expect(validateBooking({ ...valid, [field]: value }, now)[field]).toBe(error);
  });
});

describe('the parameters of the link', () => {
  it('reads one value, whatever arrives', () => {
    expect(firstParam(undefined)).toBe('');
    expect(firstParam('a')).toBe('a');
    expect(firstParam(['a', 'b'])).toBe('a');
  });

  it('keeps a service only when it belongs to the provider', () => {
    expect(initialServiceId('s1', [{ id: 's1' }])).toBe('s1');
    expect(initialServiceId('s2', [{ id: 's1' }])).toBeNull();
    expect(initialServiceId('', [])).toBeNull();
  });
});

describe('the texts', () => {
  it('has a message for each error, in the three languages', () => {
    for (const strings of Object.values(bookingStringsByLocale)) {
      expect(errorText(strings, 'day', 'required')).toBeTruthy();
      expect(errorText(strings, 'time', 'past')).toBe(strings.errors.past);
      expect(errorText(strings, 'address', 'tooShort')).toBeTruthy();
      expect(errorText(strings, 'description', 'tooLong')).toBeTruthy();
      expect(errorText(strings, 'address', undefined)).toBeUndefined();
    }
  });

  it('shows the day and a 24 hour time', () => {
    expect(formatDay(new Date(2026, 11, 4), 'fr')).toMatch(/4/);
    expect(formatTime({ hours: 9, minutes: 5 })).toBe('09:05');
  });
});
