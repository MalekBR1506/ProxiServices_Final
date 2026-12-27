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
export const createBookingSchema = z
  .object({
    providerId: id(),
    serviceId: id().optional(),
    // Required, except for an urgent request: the server sets its time (the moment of the request).
    scheduledAt: isoDate.optional(),
    urgent: z.boolean({ error: 'Must be true or false' }).optional(),
    address: text()
      .trim()
      .min(ADDRESS_MIN, `Must be at least ${ADDRESS_MIN} characters`)
      .max(ADDRESS_MAX, `Must be at most ${ADDRESS_MAX} characters`),
    description: text()
      .trim()
      .min(DESCRIPTION_MIN, `Must be at least ${DESCRIPTION_MIN} characters`)
      .max(DESCRIPTION_MAX, `Must be at most ${DESCRIPTION_MAX} characters`),
  })
  .superRefine(
    (input, context) => {
      if (input.urgent === true && input.scheduledAt !== undefined) {
        context.addIssue({
          code: 'custom',
          path: ['scheduledAt'],
          message: 'Must not be sent for an urgent request',
        });
      }
      if (input.urgent !== true && input.scheduledAt === undefined) {
        context.addIssue({ code: 'custom', path: ['scheduledAt'], message: 'Required' });
      }
    },
    // Also when another field is wrong, so that the answer lists every missing field at once.
    { when: (payload) => typeof payload.value === 'object' && payload.value !== null },
  );

export type CreateBookingBody = z.infer<typeof createBookingSchema>;

// What createBooking saves: the body, once the route has decided the time (the chosen slot, or now for
// an urgent request).
export type CreateBookingInput = Omit<CreateBookingBody, 'scheduledAt' | 'urgent'> & {
  scheduledAt: Date;
  urgent: boolean;
};

// Typed against the Prisma enum, so a status that does not exist is a type error.
export const BOOKING_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'DECLINED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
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
  status: z
    .enum(BOOKING_STATUSES, { error: 'Must be one of the seven booking statuses' })
    .optional(),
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
// `arrivalAt` is the time a provider gives when they accept an urgent request; whether the booking is
// urgent is known by the route (lib/booking/status.ts).
export const updateBookingStatusSchema = z
  .object({
    status: z.enum(REQUESTABLE_STATUSES, {
      error: (issue) =>
        issue.input === undefined
          ? 'Required'
          : 'Must be one of ACCEPTED, DECLINED, IN_PROGRESS, COMPLETED or CANCELLED',
    }),
    arrivalAt: isoDate.optional(),
  })
  .refine((input) => input.arrivalAt === undefined || input.status === 'ACCEPTED', {
    path: ['arrivalAt'],
    message: 'Only sent with ACCEPTED',
  });
