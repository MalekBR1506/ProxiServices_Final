import { describe, expect, it } from 'vitest';

import { validationError } from '../../lib/api-error';
import {
  BIO_MAX,
  PRICE_MAX,
  profileUpdateSchema,
  SERVICE_DESCRIPTION_MAX,
  serviceSchema,
  TITLE_MAX,
  TITLE_MIN,
} from '../../lib/validation/provider';
import { delegations } from '../../prisma/data/delegations';

const validProfile = {
  bio: 'Plombier depuis 10 ans, interventions rapides.',
  phone: '22 123 456',
  delegation: 'Ben Arous',
  latitude: 36.7517,
  longitude: 10.2245,
  categoryIds: ['cat-plumbing', 'cat-heating'],
};

const validService = {
  categoryId: 'cat-plumbing',
  title: 'Réparation de fuite',
  description: 'Fuite sous évier, robinet, chauffe-eau.',
  priceMin: 40,
  priceMax: 120.5,
  durationMin: 60,
};

// The `fields` of the error response for an input that must be refused (the contract shape).
async function fieldsOf(schema: typeof profileUpdateSchema | typeof serviceSchema, input: unknown) {
  const result = schema.safeParse(input);
  if (result.success) throw new Error('the input was accepted but must be refused');
  const response = validationError(result.error);
  expect(response.status).toBe(400);
  const body = await response.json();
  expect(body.error.code).toBe('VALIDATION_ERROR');
  return body.error.fields as Record<string, string>;
}

const profileFields = (input: unknown) => fieldsOf(profileUpdateSchema, input);
const serviceFields = (input: unknown) => fieldsOf(serviceSchema, input);

describe('profileUpdateSchema: valid input', () => {
  it('accepts a full profile and normalises the phone like the register route', () => {
    expect(profileUpdateSchema.parse(validProfile)).toEqual({
      ...validProfile,
      phone: '+21622123456',
    });
  });

  it.each(['+216 22 123 456', '22.123.456', '22-123-456', '22123456', '+21622123456'])(
    'accepts the phone "%s" as +21622123456',
    (phone) => {
      expect(profileUpdateSchema.parse({ phone }).phone).toBe('+21622123456');
    },
  );

  it('accepts a partial update: only the fields sent are in the result', () => {
    expect(profileUpdateSchema.parse({ bio: 'Nouvelle bio' })).toEqual({ bio: 'Nouvelle bio' });
    expect(profileUpdateSchema.parse({ delegation: 'La Marsa' })).toEqual({
      delegation: 'La Marsa',
    });
  });

  it('accepts every delegation of the seed list', () => {
    for (const { name } of delegations) {
      expect(profileUpdateSchema.safeParse({ delegation: name }).success).toBe(true);
    }
  });

  it('trims the bio and the delegation, and accepts an empty bio and Arabic text', () => {
    expect(profileUpdateSchema.parse({ bio: '  Bonjour  ', delegation: '  Radès ' })).toEqual({
      bio: 'Bonjour',
      delegation: 'Radès',
    });
    expect(profileUpdateSchema.parse({ bio: '' }).bio).toBe('');
    expect(profileUpdateSchema.parse({ bio: 'سباك منذ عشر سنوات' }).bio).toBe('سباك منذ عشر سنوات');
  });

  it('accepts a bio of exactly the maximum length', () => {
    expect(profileUpdateSchema.safeParse({ bio: 'a'.repeat(BIO_MAX) }).success).toBe(true);
  });

  it('accepts the limits of the coordinates', () => {
    for (const [latitude, longitude] of [
      [-90, -180],
      [90, 180],
      [0, 0],
    ]) {
      expect(profileUpdateSchema.safeParse({ latitude, longitude }).success).toBe(true);
    }
  });

  it('ignores fields that are not part of the schema (status, ratingAvg, userId, id)', () => {
    const parsed = profileUpdateSchema.parse({
      bio: 'ok',
      status: 'APPROVED',
      ratingAvg: 5,
      userId: 'someone-else',
      id: 'forced-id',
    });

    expect(parsed).toEqual({ bio: 'ok' });
  });
});

describe('profileUpdateSchema: invalid input', () => {
  it.each([
    ['too short', '2212345'],
    ['too long', '221234567'],
    ['starting with 1', '12 345 678'],
    ['starting with 0', '02 345 678'],
    ['with letters', '22 abc 456'],
    ['empty', ''],
    ['another country code', '+33 6 12 34 56 78'],
  ])('refuses a phone number %s', async (_label, phone) => {
    const fields = await profileFields({ phone });
    expect(Object.keys(fields)).toEqual(['phone']);
    expect(fields.phone).toMatch(/Tunisian phone number/);
  });

  it('refuses a phone that is not a string', async () => {
    expect(await profileFields({ phone: 22123456 })).toEqual({ phone: 'Must be a string' });
  });

  it.each(['Paris', 'ben arous', 'Ben  Arous', 'Tunis, Ben Arous', ''])(
    'refuses the delegation "%s"',
    async (value) => {
      expect(await profileFields({ delegation: value })).toEqual({
        delegation: 'Must be one of the delegations of Greater Tunis',
      });
    },
  );

  it('refuses a delegation that is not a string', async () => {
    expect(await profileFields({ delegation: 12 })).toEqual({ delegation: 'Must be a string' });
  });

  it.each([
    [
      'latitude above 90',
      { latitude: 90.0001, longitude: 10 },
      'latitude',
      'Must be between -90 and 90',
    ],
    [
      'latitude below -90',
      { latitude: -91, longitude: 10 },
      'latitude',
      'Must be between -90 and 90',
    ],
    [
      'longitude above 180',
      { latitude: 36, longitude: 181 },
      'longitude',
      'Must be between -180 and 180',
    ],
    [
      'longitude below -180',
      { latitude: 36, longitude: -180.5 },
      'longitude',
      'Must be between -180 and 180',
    ],
    [
      'a latitude that is text',
      { latitude: '36.8', longitude: 10 },
      'latitude',
      'Must be a number',
    ],
    [
      'a longitude that is null',
      { latitude: 36, longitude: null },
      'longitude',
      'Must be a number',
    ],
  ])('refuses %s', async (_label, input, field, message) => {
    expect(await profileFields(input)).toEqual({ [field]: message });
  });

  it('refuses a latitude without a longitude, and the other way round', async () => {
    expect(await profileFields({ latitude: 36.8 })).toEqual({
      longitude: 'Required with latitude',
    });
    expect(await profileFields({ longitude: 10.1 })).toEqual({
      latitude: 'Required with longitude',
    });
  });

  it('refuses a bio that is too long, or not a string', async () => {
    expect(await profileFields({ bio: 'a'.repeat(BIO_MAX + 1) })).toEqual({
      bio: `Must be at most ${BIO_MAX} characters`,
    });
    expect(await profileFields({ bio: 42 })).toEqual({ bio: 'Must be a string' });
  });

  it('counts the bio length after trimming', () => {
    const padded = ` ${'a'.repeat(BIO_MAX)} `;
    expect(profileUpdateSchema.safeParse({ bio: padded }).success).toBe(true);
  });

  it('refuses an empty body: at least one field must be sent', async () => {
    expect(await profileFields({})).toEqual({ body: 'Send at least one field' });
    expect(await profileFields({ status: 'APPROVED' })).toEqual({
      body: 'Send at least one field',
    });
  });

  it('refuses a body that is not an object', () => {
    for (const input of [null, 'text', 42, []]) {
      expect(profileUpdateSchema.safeParse(input).success).toBe(false);
    }
  });

  describe('categoryIds', () => {
    it('refuses an empty list', async () => {
      expect(await profileFields({ categoryIds: [] })).toEqual({
        categoryIds: 'Choose at least one category',
      });
    });

    it('refuses the same category twice', async () => {
      expect(await profileFields({ categoryIds: ['a', 'a'] })).toEqual({
        categoryIds: 'Each category must appear only once',
      });
    });

    it('refuses an id that is empty, too long, or not a string', async () => {
      expect(await profileFields({ categoryIds: [''] })).toEqual({ 'categoryIds.0': 'Required' });
      expect(await profileFields({ categoryIds: ['a'.repeat(65)] })).toEqual({
        'categoryIds.0': 'Must be at most 64 characters',
      });
      expect(await profileFields({ categoryIds: [42] })).toEqual({
        'categoryIds.0': 'Must be a string',
      });
    });

    it('refuses something that is not an array', async () => {
      expect(await profileFields({ categoryIds: 'cat-plumbing' })).toEqual({
        categoryIds: 'Must be an array of ids',
      });
    });
  });

  it('reports one message per field, all at once, in the shape of the contract', async () => {
    const response = validationError(
      profileUpdateSchema.safeParse({
        phone: '123',
        delegation: 'Paris',
        latitude: 95,
        longitude: 10,
        bio: 'a'.repeat(BIO_MAX + 1),
      }).error!,
    );

    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.message).toBe('Some fields are invalid.');
    expect(Object.keys(body.error.fields).sort()).toEqual([
      'bio',
      'delegation',
      'latitude',
      'phone',
    ]);
  });
});

describe('serviceSchema: valid input', () => {
  it('accepts a full service', () => {
    expect(serviceSchema.parse(validService)).toEqual(validService);
  });

  it('accepts a service with only the required fields: description defaults to ""', () => {
    expect(serviceSchema.parse({ categoryId: 'cat-plumbing', title: 'Dépannage' })).toEqual({
      categoryId: 'cat-plumbing',
      title: 'Dépannage',
      description: '',
    });
  });

  it('accepts a "from" price alone, an equal min and max, and 3 decimals', () => {
    expect(serviceSchema.safeParse({ ...validService, priceMax: undefined }).success).toBe(true);
    expect(serviceSchema.safeParse({ ...validService, priceMin: 50, priceMax: 50 }).success).toBe(
      true,
    );
    expect(
      serviceSchema.safeParse({ ...validService, priceMin: 19.999, priceMax: 20 }).success,
    ).toBe(true);
  });

  it('accepts the shortest and the longest title and description, and trims the title', () => {
    for (const length of [TITLE_MIN, TITLE_MAX]) {
      expect(serviceSchema.safeParse({ ...validService, title: 'a'.repeat(length) }).success).toBe(
        true,
      );
    }
    expect(
      serviceSchema.safeParse({
        ...validService,
        description: 'a'.repeat(SERVICE_DESCRIPTION_MAX),
      }).success,
    ).toBe(true);
    expect(serviceSchema.parse({ ...validService, title: '  Fuite  ' }).title).toBe('Fuite');
  });

  it('accepts the highest price the column can hold', () => {
    expect(
      serviceSchema.safeParse({ ...validService, priceMin: 1, priceMax: PRICE_MAX }).success,
    ).toBe(true);
  });

  it('ignores fields that are not part of the schema (providerId, id)', () => {
    const parsed = serviceSchema.parse({ ...validService, providerId: 'someone-else', id: 'x' });
    expect(Object.keys(parsed).sort()).toEqual([
      'categoryId',
      'description',
      'durationMin',
      'priceMax',
      'priceMin',
      'title',
    ]);
  });
});

describe('serviceSchema: invalid input', () => {
  it.each([
    ['negative', -5],
    ['zero', 0],
    ['text', '40'],
    ['null', null],
  ])('refuses a %s priceMin', async (_label, priceMin) => {
    const fields = await serviceFields({ ...validService, priceMin, priceMax: undefined });
    expect(Object.keys(fields)).toEqual(['priceMin']);
  });

  it('says why a negative price is refused', async () => {
    expect(await serviceFields({ ...validService, priceMin: -10, priceMax: undefined })).toEqual({
      priceMin: 'Must be greater than 0',
    });
    expect(await serviceFields({ ...validService, priceMin: undefined, priceMax: -1 })).toEqual({
      priceMax: 'Must be greater than 0',
    });
  });

  it('refuses a price with more than 3 decimals, or bigger than the column', async () => {
    expect(
      await serviceFields({ ...validService, priceMin: 10.0001, priceMax: undefined }),
    ).toEqual({
      priceMin: 'Must have at most 3 decimals',
    });
    expect(
      await serviceFields({ ...validService, priceMin: undefined, priceMax: PRICE_MAX + 1 }),
    ).toEqual({ priceMax: `Must be at most ${PRICE_MAX}` });
  });

  it('refuses priceMin greater than priceMax', async () => {
    expect(await serviceFields({ ...validService, priceMin: 200, priceMax: 100 })).toEqual({
      priceMax: 'Must be at least priceMin',
    });
  });

  it('refuses an empty title, a blank one, a too short one and a too long one', async () => {
    const tooShort = `Must be at least ${TITLE_MIN} characters`;
    expect(await serviceFields({ ...validService, title: '' })).toEqual({ title: tooShort });
    expect(await serviceFields({ ...validService, title: '     ' })).toEqual({ title: tooShort });
    expect(await serviceFields({ ...validService, title: 'ab' })).toEqual({ title: tooShort });
    expect(await serviceFields({ ...validService, title: 'a'.repeat(TITLE_MAX + 1) })).toEqual({
      title: `Must be at most ${TITLE_MAX} characters`,
    });
  });

  it('refuses a description that is too long, or not a string', async () => {
    expect(
      await serviceFields({
        ...validService,
        description: 'a'.repeat(SERVICE_DESCRIPTION_MAX + 1),
      }),
    ).toEqual({ description: `Must be at most ${SERVICE_DESCRIPTION_MAX} characters` });
    expect(await serviceFields({ ...validService, description: 12 })).toEqual({
      description: 'Must be a string',
    });
  });

  it.each([
    ['zero', 0, 'Must be greater than 0'],
    ['negative', -30, 'Must be greater than 0'],
    ['a decimal', 45.5, 'Must be a whole number'],
    ['text', '60', 'Must be a number'],
  ])('refuses a durationMin that is %s', async (_label, durationMin, message) => {
    expect(await serviceFields({ ...validService, durationMin })).toEqual({ durationMin: message });
  });

  it('refuses a missing or invalid categoryId', async () => {
    expect(await serviceFields({ ...validService, categoryId: undefined })).toEqual({
      categoryId: 'Required',
    });
    expect(await serviceFields({ ...validService, categoryId: '' })).toEqual({
      categoryId: 'Required',
    });
    expect(await serviceFields({ ...validService, categoryId: 'a'.repeat(65) })).toEqual({
      categoryId: 'Must be at most 64 characters',
    });
    expect(await serviceFields({ ...validService, categoryId: 7 })).toEqual({
      categoryId: 'Must be a string',
    });
  });

  it('reports every missing required field with "Required", and not the optional ones', async () => {
    expect(await serviceFields({})).toEqual({ categoryId: 'Required', title: 'Required' });
  });

  it('refuses a body that is not an object', () => {
    for (const input of [null, 'text', 42, []]) {
      expect(serviceSchema.safeParse(input).success).toBe(false);
    }
  });
});
