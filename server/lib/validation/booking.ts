import { z } from 'zod';

import type { BookingStatus } from '../../app/generated/prisma/client';

// Input rules of the booking routes (docs/api-contract.md, "Bookings"; the lifecycle is in
// docs/bookings.md). Errors are turned into the contract shape
// ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in lib/api-error.ts.

export const ADDRESS_MIN = 5;
// The same as the column: Booking.address is a String, so VARCHAR(191) in MariaDB. A longer address
// would pass the validation and then fail in the database with a 500.
export const ADDRESS_MAX = 191;
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;

// The id of a provider profile or of a service. An empty or absurdly long id can not exist.
const MAX_ID_LENGTH = 64;

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

const id = () =>
  text().min(1, 'Required').max(MAX_ID_LENGTH, `Must be at most ${MAX_ID_LENGTH} characters`);

// An ISO 8601 date and time (for example 2026-12-08T09:30:00.000Z, an offset such as +01:00 is
// accepted), turned into a Date. Which moments can be booked is in lib/booking/slot.ts.
const isoDate = text()
  .pipe(z.iso.datetime({ offset: true, error: 'Must be a valid ISO 8601 date' }))
  .transform((value) => new Date(value));

// POST /api/bookings. Whatever else the body contains (status, clientId, id...) is ignored: the
// client of a booking is the logged-in user and its status always starts as PENDING.
export const createBookingSchema = z.object({
  providerId: id(),
  serviceId: id().optional(),
  scheduledAt: isoDate,
  address: text()
    .trim()
    .min(ADDRESS_MIN, `Must be at least ${ADDRESS_MIN} characters`)
    .max(ADDRESS_MAX, `Must be at most ${ADDRESS_MAX} characters`),
  description: text()
    .trim()
    .min(DESCRIPTION_MIN, `Must be at least ${DESCRIPTION_MIN} characters`)
    .max(DESCRIPTION_MAX, `Must be at most ${DESCRIPTION_MAX} characters`),
});

export type CreateBookingInput = z.infer<typeof createBookingSchema>;

// Typed against the Prisma enum, so a status that does not exist is a type error.
export const BOOKING_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const satisfies readonly BookingStatus[];

// Pagination of the list routes (docs/api-contract.md, "Pagination"): the same rules as the admin list.
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

// A query parameter arrives as text: only a plain whole number is accepted ("abc", "0", "-1" and
// "1.5" are refused).
const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// GET /api/bookings?status=&page=&limit=
export const listBookingsQuerySchema = z.object({
  status: z.enum(BOOKING_STATUSES, { error: 'Must be one of the six booking statuses' }).optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type ListBookingsQuery = z.infer<typeof listBookingsQuerySchema>;

// The id of a booking in the URL. An id that is empty or absurdly long can not exist: the route
// answers 404 for it, like for any unknown id.
export const bookingIdSchema = z.string().min(1).max(MAX_ID_LENGTH);

// The statuses a caller can ask for with PATCH /api/bookings/{id}/status. PENDING is not one of them:
// a booking starts as PENDING when it is created and never goes back to it.
export const REQUESTABLE_STATUSES = [
  'ACCEPTED',
  'DECLINED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const satisfies readonly BookingStatus[];

export type RequestableStatus = (typeof REQUESTABLE_STATUSES)[number];

// PATCH /api/bookings/{id}/status (docs/api-contract.md, "Change the status").
export const FINAL_PRICE_MIN = 1;
// 100 000 DT: a typing mistake (an extra zero) is refused, a real job is never that high.
export const FINAL_PRICE_MAX = 100_000_000;

// The estimated price the provider gives when they accept (M35), in millimes, with the same limits as
// the final price. `maxMillimes` is the top of a range; without it the estimate is one price.
export const ESTIMATE_NOTE_MAX = 200;
export const FINAL_PRICE_REASON_MAX = 200;
// A final price more than 20 % above the top of the estimate needs a reason of the provider.
export const ESTIMATE_OVERRUN_PERCENT = 20;

const millimes = () =>
  z
    .number({ error: 'Must be a number of millimes' })
    .int('Must be a whole number of millimes')
    .min(FINAL_PRICE_MIN, `Must be at least ${FINAL_PRICE_MIN}`)
    .max(FINAL_PRICE_MAX, `Must be at most ${FINAL_PRICE_MAX}`);

// A short text: trimmed, and an empty one counts as no text.
const shortText = (max: number) =>
  z
    .string({ error: 'Must be a string' })
    .trim()
    .max(max, `Must be at most ${max} characters`)
    .transform((value) => (value === '' ? undefined : value))
    .optional();

export const estimateSchema = z
  .strictObject({
    minMillimes: millimes(),
    maxMillimes: millimes().optional(),
    note: shortText(ESTIMATE_NOTE_MAX),
  })
  .refine(
    (estimate) =>
      estimate.maxMillimes === undefined || estimate.maxMillimes >= estimate.minMillimes,
    {
      path: ['maxMillimes'],
      error: 'Must be at least the minimum',
    },
  );

export type EstimateInput = z.infer<typeof estimateSchema>;

export const updateBookingStatusSchema = z
  .object({
    status: z.enum(REQUESTABLE_STATUSES, {
      error: (issue) =>
        issue.input === undefined
          ? 'Required'
          : 'Must be one of ACCEPTED, DECLINED, IN_PROGRESS, COMPLETED or CANCELLED',
    }),
    // What the provider was paid, in millimes (1 DT = 1000 millimes): a whole number, given with COMPLETED.
    // That it is required for COMPLETED is checked after the role and the lifecycle (lib/booking/status.ts),
    // so a client who asks for COMPLETED still gets the 403 and not a 400.
    finalPriceMillimes: millimes().optional(),
    // Why the final price is far above the estimate; needed only in that case (lib/booking/status.ts).
    finalPriceReason: shortText(FINAL_PRICE_REASON_MAX),
    // The estimated price, given with ACCEPTED. That it is required is checked after the role and the
    // lifecycle (lib/booking/status.ts), like the final price.
    estimate: estimateSchema.optional(),
  })
  .refine((body) => body.finalPriceMillimes === undefined || body.status === 'COMPLETED', {
    path: ['finalPriceMillimes'],
    error: 'Only when the status is COMPLETED',
  })
  .refine((body) => body.finalPriceReason === undefined || body.status === 'COMPLETED', {
    path: ['finalPriceReason'],
    error: 'Only when the status is COMPLETED',
  })
  .refine((body) => body.estimate === undefined || body.status === 'ACCEPTED', {
    path: ['estimate'],
    error: 'Only when the status is ACCEPTED',
  });

// PATCH /api/bookings/{id}/estimate: the client confirms or refuses the estimated price (M35).
export const decideEstimateSchema = z.strictObject({
  decision: z.enum(['CONFIRMED', 'REFUSED'], { error: 'Must be CONFIRMED or REFUSED' }),
});

export type EstimateDecision = z.infer<typeof decideEstimateSchema>['decision'];
