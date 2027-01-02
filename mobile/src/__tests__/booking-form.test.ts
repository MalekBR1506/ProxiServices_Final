import {
  askedCategory,
  calendarWeeks,
  firstParam,
  initialDescription,
  initialServiceId,
  initialSlot,
  isSelectableDay,
  isTaken,
  isUrgentOpen,
  scheduledAt,
  slotsFor,
  takenPath,
  todayInTunis,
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

// 18 December 2026, 12:00 in Tunisia.
const now = new Date('2026-12-18T11:00:00.000Z');
const valid: BookingDraft = {
  serviceId: null,
  day: '2026-12-20',
  time: { hours: 9, minutes: 30 },
  address: 'Rue de la République, Ben Arous',
  description: 'Fuite au chauffe-eau.',
};

describe('scheduledAt', () => {
  it('puts the day and the time together in Tunisia time', () => {
    expect(scheduledAt('2026-12-20', { hours: 9, minutes: 30 })).toEqual(
      new Date('2026-12-20T08:30:00.000Z'),
    );
    expect(scheduledAt(null, { hours: 9, minutes: 30 })).toBeNull();
    expect(scheduledAt('2026-12-20', null)).toBeNull();
  });
});

describe('the bookable slots', () => {
  const labels = (day: string) => slotsFor(day, now).map(formatTime);

  it('go from 07:00 to 20:00 every 30 minutes', () => {
    const slots = labels('2026-12-20');
    expect(slots).toHaveLength(27);
    expect([slots[0], slots[1], slots[26]]).toEqual(['07:00', '07:30', '20:00']);
  });

  it('offer today only those at least 2 hours ahead', () => {
    expect(labels('2026-12-18')[0]).toBe('14:00');
    expect(isSelectableDay('2026-12-18', new Date('2026-12-18T19:00:00.000Z'))).toBe(false);
  });

  it('stop 28 days ahead, and nothing is in the past', () => {
    expect(isSelectableDay('2027-01-15', now)).toBe(true);
    expect(isSelectableDay('2027-01-16', now)).toBe(false);
    expect(isSelectableDay('2026-12-17', now)).toBe(false);
  });

  it('counts the day in Tunisia around midnight', () => {
    expect(todayInTunis(new Date('2026-12-18T23:30:00.000Z'))).toBe('2026-12-19');
  });

  it('fills whole weeks from Monday that cover the window', () => {
    const weeks = calendarWeeks(now);
    expect(weeks).toHaveLength(5);
    expect(weeks[0][0]).toBe('2026-12-14');
    expect(weeks.every((week) => week.length === 7)).toBe(true);
    expect(weeks.flat()).toContain('2027-01-15');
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

  it('refuses a moment less than 2 hours ahead', () => {
    const today = { ...valid, day: '2026-12-18' };
    expect(validateBooking({ ...today, time: { hours: 13, minutes: 59 } }, now).time).toBe('past');
    expect(validateBooking({ ...today, time: { hours: 14, minutes: 0 } }, now)).toEqual({});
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
    expect(formatDay('2026-12-04', 'fr')).toMatch(/4/);
    expect(formatTime({ hours: 9, minutes: 5 })).toBe('09:05');
  });
});

describe('buildBookingBody', () => {
  const draft = {
    serviceId: 'service-1',
    day: '2026-12-22',
    time: { hours: 9, minutes: 30 },
    address: '  Rue de la République  ',
    description: '  Fuite au chauffe-eau  ',
  };

  it('sends one ISO moment and trimmed texts', () => {
    expect(buildBookingBody('provider-1', draft)).toEqual({
      providerId: 'provider-1',
      serviceId: 'service-1',
      scheduledAt: '2026-12-22T08:30:00.000Z',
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

describe('an urgent request', () => {
  const urgent: BookingDraft = {
    serviceId: null,
    day: null,
    time: null,
    address: 'Rue de la République, Ben Arous',
    description: 'Coupure de courant, le disjoncteur saute.',
    urgent: true,
  };

  it.each([
    ['06:59', '2026-12-18T05:59:00.000Z', false],
    ['07:00', '2026-12-18T06:00:00.000Z', true],
    ['19:59', '2026-12-18T18:59:00.000Z', true],
    ['20:00', '2026-12-18T19:00:00.000Z', false],
  ])('is open or not at %s in Tunisia', (_label, moment, open) => {
    expect(isUrgentOpen(new Date(moment))).toBe(open);
  });

  it('needs no day and no time, but still the address and the problem', () => {
    expect(validateBooking(urgent, now)).toEqual({});
    expect(validateBooking({ ...urgent, address: '', description: '' }, now)).toEqual({
      address: 'required',
      description: 'required',
    });
  });

  it('is refused while the day is closed', () => {
    expect(validateBooking(urgent, new Date('2026-12-18T22:00:00.000Z'))).toEqual({
      urgent: 'closed',
    });
  });

  it('sends the flag and no time, with the other fields trimmed', () => {
    expect(buildBookingBody('provider-1', { ...urgent, address: '  Rue de Tunis  ' })).toEqual({
      providerId: 'provider-1',
      urgent: true,
      address: 'Rue de Tunis',
      description: 'Coupure de courant, le disjoncteur saute.',
    });
  });

  it('ignores a day and a time left from before the switch was turned on', () => {
    const body = buildBookingBody('provider-1', {
      ...urgent,
      day: '2026-12-22',
      time: { hours: 9, minutes: 30 },
    });
    expect(body).not.toHaveProperty('scheduledAt');
    expect(body).toHaveProperty('urgent', true);
  });

  it('does not send the flag for a normal booking', () => {
    expect(buildBookingBody('provider-1', valid)).not.toHaveProperty('urgent');
  });

  it('shows OUTSIDE_HOURS under the switch', () => {
    const error = new ApiError({ status: 400, code: 'OUTSIDE_HOURS', message: 'for developers' });
    expect(readSubmitError(error)).toEqual({
      fields: { urgent: 'outsideHours' },
      failure: 'fields',
    });
  });

  it.each(['fr', 'ar', 'en'] as const)('has its texts in %s', (locale) => {
    const strings = bookingStringsByLocale[locale];
    for (const text of [
      strings.urgent,
      strings.urgentHint,
      strings.asap,
      strings.asapSummary,
      strings.urgentClosed,
    ]) {
      expect(text.length).toBeGreaterThan(5);
    }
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
  it('reads a bookable slot as a day and a time in Tunisia', () => {
    expect(initialSlot('2026-12-22T08:30:00.000Z', now)).toEqual({
      day: '2026-12-22',
      time: { hours: 9, minutes: 30 },
    });
  });

  it('accepts an offset', () => {
    expect(initialSlot('2026-12-22T09:30:00+01:00', now)?.time).toEqual({ hours: 9, minutes: 30 });
  });

  it.each([
    '',
    'demain',
    '2026-12-22',
    '2026-12-22T09:30',
    '2026-13-45T09:30:00Z',
    '2020-01-01T09:00:00Z',
    '2026-12-22T09:15:00Z',
    '2026-12-22T22:00:00Z',
    '2027-03-01T09:00:00Z',
  ])('ignores "%s"', (asked) => {
    expect(initialSlot(asked, now)).toBeNull();
  });
});

describe('the refusals of the slot rules', () => {
  it('shows them under the time or the day', () => {
    const refused = (code: string) =>
      readSubmitError(new ApiError({ status: 400, code, message: 'for developers' })).fields;
    expect(refused('INVALID_SLOT')).toEqual({ time: 'invalidSlot' });
    expect(refused('OUT_OF_RANGE')).toEqual({ day: 'outOfRange' });
  });
});

describe('the slots that are taken', () => {
  it('knows a taken slot, however the server writes the moment', () => {
    const nine = { hours: 9, minutes: 0 };

    expect(isTaken('2026-12-24', nine, ['2026-12-24T08:00:00.000Z'])).toBe(true);
    expect(isTaken('2026-12-24', nine, ['2026-12-24T09:00:00+01:00'])).toBe(true);
    expect(isTaken('2026-12-25', nine, ['2026-12-24T08:00:00.000Z'])).toBe(false);
    expect(isTaken('2026-12-24', nine, [])).toBe(false);
  });

  it('asks the slots of one provider and one day', () => {
    expect(takenPath('p 1', '2026-12-24')).toBe('/api/providers/p%201/taken-slots?day=2026-12-24');
  });
});
