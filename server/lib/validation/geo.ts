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
