import { z } from 'zod';

import { slotsQuerySchema } from './slots';
import { ESTIMATED_DURATION_MAX, ESTIMATED_DURATION_MIN } from './schedule';

// The query of GET /api/providers/{id}/free-times: ?date=YYYY-MM-DD (the day in Tunis, as for the slots),
// `durationMin` (whole minutes, optional: one hour by default), and the place of the job as `latitude`
// and `longitude` (both or none, optional: without them the travel is a fixed 20 minutes).
const number = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d+)?$/, message)
    .transform(Number)
    .refine((value) => value >= min && value <= max, message);

export const freeTimesQuerySchema = slotsQuerySchema
  .extend({
    durationMin: z
      .string()
      .regex(/^[1-9]\d*$/, 'Must be a whole number of minutes')
      .transform(Number)
      .refine(
        (value) => value >= ESTIMATED_DURATION_MIN && value <= ESTIMATED_DURATION_MAX,
        `Must be between ${ESTIMATED_DURATION_MIN} and ${ESTIMATED_DURATION_MAX}`,
      )
      .optional(),
    latitude: number(-90, 90, 'Must be a latitude between -90 and 90').optional(),
    longitude: number(-180, 180, 'Must be a longitude between -180 and 180').optional(),
  })
  .refine((query) => (query.latitude === undefined) === (query.longitude === undefined), {
    message: 'Give both latitude and longitude, or none',
    path: ['latitude'],
  });
