import { z } from 'zod';

import { delegations } from '../../prisma/data/delegations';
import { phone, text } from './auth';
import { serviceAreaSchema } from './service-area';

// Input rules of the provider profile and of its services. The fields are the ones of the Prisma
// models ProviderProfile and Service. Errors are turned into the contract shape
// ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in lib/api-error.ts.

export const BIO_MAX = 500;
export const TITLE_MIN = 3;
export const TITLE_MAX = 80;
export const SERVICE_DESCRIPTION_MAX = 500;

// Service.priceMin and priceMax are DECIMAL(10,3): 7 digits before the point, 3 after. A bigger or
// more precise price would pass the validation and then be refused or rounded by the database.
export const PRICE_MAX = 9_999_999.999;
const PRICE_DECIMALS = 3;

// Service.durationMin is an INT (32 bits).
const DURATION_MAX = 2_147_483_647;

// The id of a category. An empty or absurdly long id can not exist.
const MAX_ID_LENGTH = 64;

const id = () =>
  text().min(1, 'Required').max(MAX_ID_LENGTH, `Must be at most ${MAX_ID_LENGTH} characters`);

const number = () =>
  z.number({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a number') });

// The delegations of Greater Tunis: the shared list of the seed and of the search (an exact match,
// like the search filter).
const delegationNames: ReadonlySet<string> = new Set(delegations.map(({ name }) => name));

const delegation = text()
  .trim()
  .refine((value) => delegationNames.has(value), 'Must be one of the delegations of Greater Tunis');

const coordinate = (min: number, max: number) =>
  number()
    .min(min, `Must be between ${min} and ${max}`)
    .max(max, `Must be between ${min} and ${max}`);

const price = () =>
  number()
    .positive('Must be greater than 0')
    .max(PRICE_MAX, `Must be at most ${PRICE_MAX}`)
    .refine(
      (value) =>
        Math.abs(value * 10 ** PRICE_DECIMALS - Math.round(value * 10 ** PRICE_DECIMALS)) < 1e-6,
      `Must have at most ${PRICE_DECIMALS} decimals`,
    );

// PATCH of the profile of the logged-in provider. Every field is optional (only what is sent is
// changed), but at least one must be sent. Whatever else the body contains (status, ratingAvg, userId,
// id...) is ignored: the profile is the caller's own, and its status is for the admin only.
export const profileUpdateSchema = z
  .object({
    bio: text().trim().max(BIO_MAX, `Must be at most ${BIO_MAX} characters`).optional(),
    phone: phone.optional(),
    delegation: delegation.optional(),
    latitude: coordinate(-90, 90).optional(),
    longitude: coordinate(-180, 180).optional(),
    // The zone the provider works in (R15): a circle or a polygon, or null to remove it.
    serviceArea: serviceAreaSchema.nullable().optional(),
    categoryIds: z
      .array(id(), {
        error: (issue) => (issue.input === undefined ? 'Required' : 'Must be an array of ids'),
      })
      .min(1, 'Choose at least one category')
      .refine((ids) => new Set(ids).size === ids.length, 'Each category must appear only once')
      .optional(),
  })
  .superRefine((profile, context) => {
    if (Object.values(profile).every((value) => value === undefined)) {
      context.addIssue({ code: 'custom', path: ['body'], message: 'Send at least one field' });
    }
    // A position is a pair: a latitude alone, or a longitude alone, means nothing.
    if (profile.latitude !== undefined && profile.longitude === undefined) {
      context.addIssue({ code: 'custom', path: ['longitude'], message: 'Required with latitude' });
    }
    if (profile.longitude !== undefined && profile.latitude === undefined) {
      context.addIssue({ code: 'custom', path: ['latitude'], message: 'Required with longitude' });
    }
  });

export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;

// A service of the logged-in provider. The prices and the duration are optional (the columns can be
// empty): a provider can give only "from" price. When both prices are given, priceMin <= priceMax.
export const serviceSchema = z
  .object({
    categoryId: id(),
    title: text()
      .trim()
      .min(TITLE_MIN, `Must be at least ${TITLE_MIN} characters`)
      .max(TITLE_MAX, `Must be at most ${TITLE_MAX} characters`),
    description: text()
      .trim()
      .max(SERVICE_DESCRIPTION_MAX, `Must be at most ${SERVICE_DESCRIPTION_MAX} characters`)
      .optional()
      .default(''),
    priceMin: price().optional(),
    priceMax: price().optional(),
    durationMin: number()
      .int('Must be a whole number')
      .positive('Must be greater than 0')
      .max(DURATION_MAX, `Must be at most ${DURATION_MAX}`)
      .optional(),
  })
  .superRefine((service, context) => {
    if (
      service.priceMin !== undefined &&
      service.priceMax !== undefined &&
      service.priceMin > service.priceMax
    ) {
      context.addIssue({
        code: 'custom',
        path: ['priceMax'],
        message: 'Must be at least priceMin',
      });
    }
  });

export type ServiceInput = z.infer<typeof serviceSchema>;

// The id of a service in the path. An id that is empty or too long can not exist (it is a 404).
export const serviceIdSchema = z.string().min(1).max(64);
