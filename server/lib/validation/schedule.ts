import { z } from 'zod';

// The schedule fields of a booking (R35): the columns exist, the routes that write them come with M41
// (Malek) and I35 (Imen). These are the limits those routes must use, so that the two features agree.
// Every value is a whole number of minutes. Errors are turned into the contract shape by
// validationError in lib/api-error.ts.

// How long the job should take: from 1 minute to one day.
export const ESTIMATED_DURATION_MIN = 1;
export const ESTIMATED_DURATION_MAX = 1440;

// How long the provider needs to get to the job: 0 (already there) to 10 hours (the far south of
// Tunisia from the north).
export const TRAVEL_TIME_MIN = 0;
export const TRAVEL_TIME_MAX = 600;

const minutes = (min: number, max: number) =>
  z
    .number({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a number') })
    .int('Must be a whole number of minutes')
    .min(min, `Must be at least ${min}`)
    .max(max, `Must be at most ${max}`);

export const estimatedDurationMin = () => minutes(ESTIMATED_DURATION_MIN, ESTIMATED_DURATION_MAX);
export const travelTimeMin = () => minutes(TRAVEL_TIME_MIN, TRAVEL_TIME_MAX);

// The planning of a booking: both optional, `null` clears a value.
export const bookingEstimateSchema = z
  .object({
    estimatedDurationMin: estimatedDurationMin().nullable().optional(),
    travelTimeMin: travelTimeMin().nullable().optional(),
  })
  .strict();
export type BookingEstimateInput = z.infer<typeof bookingEstimateSchema>;
