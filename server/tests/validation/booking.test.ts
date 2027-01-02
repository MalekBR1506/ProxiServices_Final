import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { validationError } from '../../lib/api-error';
import {
  ADDRESS_MAX,
  ADDRESS_MIN,
  BOOKING_STATUSES,
  bookingIdSchema,
  createBookingSchema,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  listBookingsQuerySchema,
  REQUESTABLE_STATUSES,
  updateBookingStatusSchema,
} from '../../lib/validation/booking';

// The clock is frozen, so "in the future" does not depend on the day the tests run.
const NOW = new Date('2026-12-06T10:00:00.000Z');

const valid = {
  providerId: 'cm4pp0001',
  serviceId: 'cm4sv0001',
  scheduledAt: '2026-12-08T09:30:00.000Z',
  address: 'Rue de la République, Ben Arous',
  description: 'Fuite chauffe-eau. Vanne déjà fermée.',
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

// The `fields` of the error response for an input that must be refused (the contract shape).
async function fieldsOf(input: unknown) {
  const result = createBookingSchema.safeParse(input);
  if (result.success) throw new Error('the input was accepted but must be refused');
  const response = validationError(result.error);
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.error.code).toBe('VALIDATION_ERROR');
  return body.error.fields as Record<string, string>;
}

describe('createBookingSchema: the point of the client', () => {
  it('keeps a latitude and a longitude, or none', () => {
    expect(
      createBookingSchema.parse({ ...valid, latitude: 36.75, longitude: 10.22 }),
    ).toMatchObject({
      latitude: 36.75,
      longitude: 10.22,
    });
    const without = createBookingSchema.parse(valid);
    expect(without.latitude).toBeUndefined();
    expect(without.longitude).toBeUndefined();
  });

  it.each([
    [{ latitude: 36.75 }, { longitude: 'Required with latitude' }],
    [{ longitude: 10.2 }, { latitude: 'Required with longitude' }],
    [{ latitude: 90.5, longitude: 10 }, { latitude: 'Must be between -90 and 90' }],
    [{ latitude: 36, longitude: 180.5 }, { longitude: 'Must be between -180 and 180' }],
    [{ latitude: '36', longitude: 10 }, { latitude: 'Must be a number' }],
  ])('refuses %j', async (point, fields) => {
    expect(await fieldsOf({ ...valid, ...point })).toEqual(fields);
  });

  it('accepts the limits of the map', () => {
    expect(createBookingSchema.safeParse({ ...valid, latitude: -90, longitude: 180 }).success).toBe(
      true,
    );
  });
});

describe('updateBookingStatusSchema: the position of the provider', () => {
  it('keeps the position that comes with a status', () => {
    expect(
      updateBookingStatusSchema.parse({ status: 'ON_THE_WAY', latitude: 36.8, longitude: 10.18 }),
    ).toEqual({ status: 'ON_THE_WAY', latitude: 36.8, longitude: 10.18 });
  });

  it('accepts the status alone', () => {
    expect(updateBookingStatusSchema.parse({ status: 'ON_THE_WAY' })).toEqual({
      status: 'ON_THE_WAY',
    });
  });

  it.each([{ latitude: 36.8 }, { longitude: 10.18 }, { latitude: 95, longitude: 10 }])(
    'refuses the position %j',
    (position) => {
      expect(
        updateBookingStatusSchema.safeParse({ status: 'ON_THE_WAY', ...position }).success,
      ).toBe(false);
    },
  );
});

describe('createBookingSchema: valid input', () => {
  it('accepts the example of the contract and turns the date into a Date', () => {
    const parsed = createBookingSchema.parse(valid);

    expect(parsed).toEqual({ ...valid, scheduledAt: new Date('2026-12-08T09:30:00.000Z') });
    expect(parsed.scheduledAt).toBeInstanceOf(Date);
  });

  it('accepts a booking without a service', () => {
    // The key is absent from the body, not just undefined.
    const withoutService = Object.fromEntries(
      Object.entries(valid).filter(([key]) => key !== 'serviceId'),
    );
    expect('serviceId' in withoutService).toBe(false);

    const parsed = createBookingSchema.parse(withoutService);

    expect(parsed.serviceId).toBeUndefined();
    expect('serviceId' in parsed).toBe(false);
  });

  it('trims the address and the description', () => {
    const parsed = createBookingSchema.parse({
      ...valid,
      address: '  Rue de la République  ',
      description: '   Fuite chauffe-eau, vanne fermée.  ',
    });

    expect(parsed.address).toBe('Rue de la République');
    expect(parsed.description).toBe('Fuite chauffe-eau, vanne fermée.');
  });

  it('accepts Arabic and accented text', () => {
    const parsed = createBookingSchema.parse({
      ...valid,
      address: 'شارع الحبيب بورقيبة، تونس',
      description: 'تسرب في سخان الماء، الصمام مغلق',
    });

    expect(parsed.address).toBe('شارع الحبيب بورقيبة، تونس');
  });

  it('ignores fields that are not part of the schema (status, clientId, id)', () => {
    const parsed = createBookingSchema.parse({
      ...valid,
      status: 'COMPLETED',
      clientId: 'someone-else',
      id: 'forced-id',
    });

    expect(Object.keys(parsed).sort()).toEqual([
      'address',
      'description',
      'providerId',
      'scheduledAt',
      'serviceId',
    ]);
  });
});

describe('createBookingSchema: scheduledAt', () => {
  // Which moments can be booked is checked by the route (tests/bookings/slot.test.ts).
  it('only reads the date: a past one is a valid date', () => {
    const past = createBookingSchema.parse({ ...valid, scheduledAt: '2026-12-01T09:30:00.000Z' });

    expect(past.scheduledAt.toISOString()).toBe('2026-12-01T09:30:00.000Z');
  });

  it('accepts a date without milliseconds, and with an offset', () => {
    const plain = createBookingSchema.parse({ ...valid, scheduledAt: '2026-12-08T09:30:00Z' });
    const offset = createBookingSchema.parse({
      ...valid,
      scheduledAt: '2026-12-08T10:30:00+01:00',
    });

    expect(plain.scheduledAt.toISOString()).toBe('2026-12-08T09:30:00.000Z');
    expect(offset.scheduledAt.toISOString()).toBe('2026-12-08T09:30:00.000Z');
  });

  it.each([
    ['text', 'tomorrow'],
    ['a date without a time', '2026-12-08'],
    ['a time without a date', '09:30:00Z'],
    ['an impossible day', '2026-02-30T09:30:00.000Z'],
    ['an impossible hour', '2026-12-08T25:30:00.000Z'],
    ['no time zone', '2026-12-08T09:30:00'],
    ['an empty string', ''],
  ])('refuses %s', async (_label, scheduledAt) => {
    expect(await fieldsOf({ ...valid, scheduledAt })).toEqual({
      scheduledAt: 'Must be a valid ISO 8601 date',
    });
  });

  it.each([
    ['a number', 1_796_722_200_000],
    ['null', null],
    ['an object', {}],
  ])('refuses %s: it must be a string', async (_label, scheduledAt) => {
    expect(await fieldsOf({ ...valid, scheduledAt })).toEqual({ scheduledAt: 'Must be a string' });
  });
});

describe('createBookingSchema: address and description', () => {
  it('accepts the shortest and the longest address', () => {
    for (const length of [ADDRESS_MIN, ADDRESS_MAX]) {
      expect(createBookingSchema.safeParse({ ...valid, address: 'a'.repeat(length) }).success).toBe(
        true,
      );
    }
  });

  it('refuses an address that is too short or too long', async () => {
    expect(await fieldsOf({ ...valid, address: 'a'.repeat(ADDRESS_MIN - 1) })).toEqual({
      address: `Must be at least ${ADDRESS_MIN} characters`,
    });
    expect(await fieldsOf({ ...valid, address: 'a'.repeat(ADDRESS_MAX + 1) })).toEqual({
      address: `Must be at most ${ADDRESS_MAX} characters`,
    });
  });

  it('counts the length after trimming: spaces do not make a short address long enough', async () => {
    expect(await fieldsOf({ ...valid, address: '   ab   ' })).toEqual({
      address: `Must be at least ${ADDRESS_MIN} characters`,
    });
    expect(await fieldsOf({ ...valid, address: ' '.repeat(50) })).toEqual({
      address: `Must be at least ${ADDRESS_MIN} characters`,
    });
  });

  it('accepts the shortest and the longest description', () => {
    for (const length of [DESCRIPTION_MIN, DESCRIPTION_MAX]) {
      const result = createBookingSchema.safeParse({ ...valid, description: 'a'.repeat(length) });
      expect(result.success).toBe(true);
    }
  });

  it('refuses a description that is too short or too long', async () => {
    expect(await fieldsOf({ ...valid, description: 'a'.repeat(DESCRIPTION_MIN - 1) })).toEqual({
      description: `Must be at least ${DESCRIPTION_MIN} characters`,
    });
    expect(await fieldsOf({ ...valid, description: 'a'.repeat(DESCRIPTION_MAX + 1) })).toEqual({
      description: `Must be at most ${DESCRIPTION_MAX} characters`,
    });
  });

  it('refuses text that is not a string', async () => {
    expect(
      await fieldsOf({ ...valid, address: 12345, description: ['a long enough text'] }),
    ).toEqual({ address: 'Must be a string', description: 'Must be a string' });
  });
});

describe('createBookingSchema: providerId and serviceId', () => {
  it('refuses an empty id, a too long id and an id that is not a string', async () => {
    expect(await fieldsOf({ ...valid, providerId: '', serviceId: '' })).toEqual({
      providerId: 'Required',
      serviceId: 'Required',
    });
    expect(await fieldsOf({ ...valid, providerId: 'a'.repeat(65) })).toEqual({
      providerId: 'Must be at most 64 characters',
    });
    expect(await fieldsOf({ ...valid, providerId: 42, serviceId: null })).toEqual({
      providerId: 'Must be a string',
      serviceId: 'Must be a string',
    });
  });
});

describe('createBookingSchema: missing fields and the error response', () => {
  it('reports every missing required field with "Required", and not the optional serviceId', async () => {
    expect(await fieldsOf({})).toEqual({
      providerId: 'Required',
      scheduledAt: 'Required',
      address: 'Required',
      description: 'Required',
    });
  });

  it('refuses a body that is not an object', async () => {
    for (const input of [null, 'text', 42, []]) {
      const result = createBookingSchema.safeParse(input);
      expect(result.success).toBe(false);
    }
  });

  it('reports one message per field, all at once, in the shape of the contract', async () => {
    const result = createBookingSchema.safeParse({
      providerId: '',
      scheduledAt: '2020-01-01T00:00:00Z',
      address: 'abc',
      description: 'short',
    });
    if (result.success) throw new Error('must be refused');

    const response = validationError(result.error);

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Some fields are invalid.',
        fields: {
          providerId: 'Required',
          address: `Must be at least ${ADDRESS_MIN} characters`,
          description: `Must be at least ${DESCRIPTION_MIN} characters`,
        },
      },
    });
  });
});

describe('listBookingsQuerySchema', () => {
  it('accepts no parameter, and leaves the defaults to the route', () => {
    expect(listBookingsQuerySchema.parse({})).toEqual({});
  });

  it('turns page and limit into numbers, and accepts a status', () => {
    expect(listBookingsQuerySchema.parse({ status: 'PENDING', page: '2', limit: '50' })).toEqual({
      status: 'PENDING',
      page: 2,
      limit: 50,
    });
  });

  it.each(BOOKING_STATUSES)('accepts the status %s', (status) => {
    expect(listBookingsQuerySchema.safeParse({ status }).success).toBe(true);
  });

  it('knows exactly the seven statuses of the lifecycle', () => {
    expect([...BOOKING_STATUSES]).toEqual([
      'PENDING',
      'ACCEPTED',
      'ON_THE_WAY',
      'DECLINED',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
      'EXPIRED',
    ]);
  });

  it.each(['', 'pending', 'DONE', 'PENDING,ACCEPTED'])('refuses the status "%s"', (status) => {
    expect(listBookingsQuerySchema.safeParse({ status }).success).toBe(false);
  });

  it.each(['0', '-1', '1.5', 'abc', '', '01', ' 2', '1e3'])('refuses page "%s"', (page) => {
    expect(listBookingsQuerySchema.safeParse({ page }).success).toBe(false);
  });

  it('accepts a limit up to 50 and refuses 51', () => {
    expect(listBookingsQuerySchema.safeParse({ limit: '50' }).success).toBe(true);
    expect(listBookingsQuerySchema.safeParse({ limit: '51' }).success).toBe(false);
  });
});

describe('bookingIdSchema', () => {
  it('accepts an id of 1 to 64 characters', () => {
    expect(bookingIdSchema.safeParse('a').success).toBe(true);
    expect(bookingIdSchema.safeParse('a'.repeat(64)).success).toBe(true);
  });

  it('refuses an empty id and a longer one: it can not exist', () => {
    expect(bookingIdSchema.safeParse('').success).toBe(false);
    expect(bookingIdSchema.safeParse('a'.repeat(65)).success).toBe(false);
  });
});

describe('updateBookingStatusSchema', () => {
  it.each(['ACCEPTED', 'ON_THE_WAY', 'DECLINED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])(
    'accepts %s',
    (status) => {
      expect(updateBookingStatusSchema.parse({ status })).toEqual({ status });
    },
  );

  it('knows the six statuses that can be asked for, and not PENDING', () => {
    expect([...REQUESTABLE_STATUSES]).toEqual([
      'ACCEPTED',
      'ON_THE_WAY',
      'DECLINED',
      'IN_PROGRESS',
      'COMPLETED',
      'CANCELLED',
    ]);
  });

  it('says "Required" for a missing status, and lists the statuses for a wrong one', () => {
    const message = (input: unknown) => {
      const result = updateBookingStatusSchema.safeParse(input);
      if (result.success) throw new Error('must be refused');
      return result.error.issues[0].message;
    };

    expect(message({})).toBe('Required');
    expect(message({ status: 'PENDING' })).toMatch(/Must be one of ACCEPTED/);
    expect(message({ status: 'accepted' })).toMatch(/Must be one of ACCEPTED/);
  });

  it('ignores other fields', () => {
    expect(updateBookingStatusSchema.parse({ status: 'CANCELLED', clientId: 'x' })).toEqual({
      status: 'CANCELLED',
    });
  });
});
