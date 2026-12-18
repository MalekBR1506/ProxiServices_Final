import {
  askedCategory,
  firstParam,
  initialDescription,
  initialServiceId,
  initialSlot,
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
import { buildBookingBody, readSubmitError } from '@/components/booking/submit';
import { ApiError } from '@/lib/api';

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

describe('buildBookingBody', () => {
  const draft = {
    serviceId: 'service-1',
    day: new Date(2026, 11, 22),
    time: { hours: 9, minutes: 30 },
    address: '  Rue de la République  ',
    description: '  Fuite au chauffe-eau  ',
  };

  it('sends one ISO moment and trimmed texts', () => {
    expect(buildBookingBody('provider-1', draft)).toEqual({
      providerId: 'provider-1',
      serviceId: 'service-1',
      scheduledAt: new Date(2026, 11, 22, 9, 30).toISOString(),
      address: 'Rue de la République',
      description: 'Fuite au chauffe-eau',
    });
  });

  it('leaves out the service when none is chosen', () => {
    for (const serviceId of [null, '']) {
      expect(buildBookingBody('provider-1', { ...draft, serviceId })).not.toHaveProperty(
        'serviceId',
      );
    }
  });

  it('is null while the time is missing', () => {
    expect(buildBookingBody('provider-1', { ...draft, time: null })).toBeNull();
  });
});

describe('readSubmitError', () => {
  const apiError = (status: number, code: string, fields?: Record<string, string>) =>
    new ApiError({ status, code, message: 'for developers', fields });

  it('puts the server field errors under the fields of the form', () => {
    const fields = { scheduledAt: 'x', serviceId: 'x', address: 'x', description: 'x' };
    expect(readSubmitError(apiError(400, 'VALIDATION_ERROR', fields))).toEqual({
      fields: {
        time: 'invalid',
        serviceId: 'invalid',
        address: 'invalid',
        description: 'invalid',
      },
      failure: 'fields',
    });
  });

  it('shows a taken slot under the time', () => {
    expect(readSubmitError(apiError(409, 'SLOT_TAKEN'))).toEqual({
      fields: { time: 'slotTaken' },
      failure: 'slotTaken',
    });
  });

  it.each([
    [apiError(404, 'NOT_FOUND'), 'unavailable'],
    [apiError(0, 'NETWORK_ERROR'), 'network'],
    [apiError(500, 'INTERNAL_ERROR'), 'generic'],
    [apiError(400, 'VALIDATION_ERROR', { providerId: 'x' }), 'generic'],
    [new Error('boom'), 'generic'],
    [apiError(401, 'UNAUTHENTICATED'), null],
  ])('%s gives %s', (error, failure) => {
    expect(readSubmitError(error)).toEqual({ fields: {}, failure });
  });
});

describe('prefill from the chatbot', () => {
  const electricity = {
    slug: 'electricity',
    nameFr: 'Électricité',
    nameAr: 'كهرباء',
    nameEn: 'Electricity',
    icon: 'flash',
  };

  it('keeps a category of the provider only', () => {
    expect(askedCategory('electricity', [electricity])).toBe(electricity);
    expect(askedCategory('plumbing', [electricity])).toBeNull();
    expect(askedCategory('', [electricity])).toBeNull();
  });

  it('trims the description and cuts it to the field', () => {
    expect(initialDescription('  Fuite chauffe-eau  ')).toBe('Fuite chauffe-eau');
    expect(initialDescription('a'.repeat(1200))).toHaveLength(1000);
  });
});

describe('initialSlot', () => {
  const moment = new Date(2026, 11, 22, 9, 30);

  it('reads a future slot as the day and time of the phone', () => {
    expect(initialSlot(moment.toISOString(), now)).toEqual({
      day: moment,
      time: { hours: 9, minutes: 30 },
    });
  });

  it('accepts an offset', () => {
    expect(initialSlot('2026-12-22T09:30:00+01:00', now)?.day).toEqual(
      new Date('2026-12-22T08:30:00.000Z'),
    );
  });

  it.each([
    '',
    'demain',
    '2026-12-22',
    '2026-12-22T09:30',
    '2026-13-45T09:30:00Z',
    '2020-01-01T09:00:00Z',
  ])('ignores "%s"', (asked) => {
    expect(initialSlot(asked, now)).toBeNull();
  });
});
