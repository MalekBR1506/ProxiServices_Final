import { z } from 'zod';

import { text } from './auth';

export const PLACE_QUERY_MIN = 2;
export const PLACE_QUERY_MAX = 100;

// GET /api/geo/search?q=...&language=fr. `language` is the language of the names in the answer.
export const placeSearchSchema = z.object({
  q: text()
    .trim()
    .min(PLACE_QUERY_MIN, `Must be at least ${PLACE_QUERY_MIN} characters`)
    .max(PLACE_QUERY_MAX, `Must be at most ${PLACE_QUERY_MAX} characters`),
  language: z.enum(['fr', 'en', 'ar'], { error: 'Must be fr, en or ar' }).optional(),
});

export type PlaceSearchInput = z.infer<typeof placeSearchSchema>;

// A degree in the query string: "36.7468" or "-3". Refused when it is not a number or out of range.
const degrees = (min: number, max: number) =>
  z
    .string()
    .trim()
    .regex(/^-?\d+(\.\d+)?$/, 'Must be a number')
    .transform(Number)
    .pipe(z.number().min(min, `Must be at least ${min}`).max(max, `Must be at most ${max}`));

// GET /api/geo/place?lat=36.7468&lng=10.3046&language=fr: the place of a point.
export const placeAtSchema = z.object({
  lat: degrees(-90, 90),
  lng: degrees(-180, 180),
  language: z.enum(['fr', 'en', 'ar'], { error: 'Must be fr, en or ar' }).optional(),
});

export type PlaceAtInput = z.infer<typeof placeAtSchema>;
