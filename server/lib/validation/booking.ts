import { z } from 'zod';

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
// accepted), turned into a Date, that must be after the moment of the request.
const futureDate = text()
  .pipe(z.iso.datetime({ offset: true, error: 'Must be a valid ISO 8601 date' }))
  .transform((value) => new Date(value))
  .refine((date) => date.getTime() > Date.now(), 'Must be in the future');

// POST /api/bookings. Whatever else the body contains (status, clientId, id...) is ignored: the
// client of a booking is the logged-in user and its status always starts as PENDING.
export const createBookingSchema = z.object({
  providerId: id(),
  serviceId: id().optional(),
  scheduledAt: futureDate,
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
