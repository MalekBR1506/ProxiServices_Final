import { z } from 'zod';

import { DEFAULT_LIMIT, MAX_LIMIT } from './admin';

export { DEFAULT_LIMIT, MAX_LIMIT };

// A query parameter arrives as text: only a plain whole number is accepted ("abc", "0", "-1" and
// "1.5" are refused).
const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// GET /api/favourites?page=&limit=
export const favouritesQuerySchema = z.object({
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type FavouritesQuery = z.infer<typeof favouritesQuerySchema>;
