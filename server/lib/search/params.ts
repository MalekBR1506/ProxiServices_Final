import { z } from 'zod';

import { GOVERNORATES } from '@/lib/geo';

import { SORTS } from './sort';

const text = (max: number) => z.string().trim().min(1, 'Must not be empty').max(max);

// Query parameters arrive as strings: only a plain number is accepted ("abc" and "" are refused).
const numberParam = (min: number, max: number) =>
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/, 'Must be a number')
    .transform(Number)
    .pipe(z.number().min(min, `Must be at least ${min}`).max(max, `Must be at most ${max}`));

export const providersQuerySchema = z.object({
  category: text(64).optional(), // category slug
  // One of the 24 governorates (TUNIS, SFAX...), derived from the position of the provider.
  governorate: z
    .enum(
      GOVERNORATES.map(({ code }) => code),
      { error: 'Must be one of the 24 governorates' },
    )
    .optional(),
  area: text(100).optional(), // exact match on the area name
  delegation: text(100).optional(), // the old name of `area`, kept until the apps send `area`
  // Trimmed; an empty q is ignored (it is not an error).
  q: z.string().trim().max(100).optional(),
  lat: numberParam(-90, 90).optional(),
  lng: numberParam(-180, 180).optional(),
  radius: numberParam(0.1, 100).optional(), // km
  sort: z.enum(SORTS).optional(),
  // R26: the lowest average rating, and the range of the "from" price (the lowest priceMin of the
  // services, in DT, the price that the app shows and that sort=price uses).
  minRating: numberParam(0, 5).optional(),
  priceMin: numberParam(0, 100000).optional(),
  priceMax: numberParam(0, 100000).optional(),
  page: z
    .string()
    .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
    .transform(Number)
    .optional(),
});

export type ProvidersQuery = z.infer<typeof providersQuerySchema>;

// Rules that link several parameters. Checked only once every parameter is valid on its own,
// so a bad value never produces a second, confusing error.
export function checkQueryCombination(query: ProvidersQuery): Record<string, string> | null {
  const fields: Record<string, string> = {};
  const hasPoint = query.lat !== undefined && query.lng !== undefined;

  if (query.lat === undefined && query.lng !== undefined) {
    fields.lat = 'lat and lng must be sent together';
  }
  if (query.lng === undefined && query.lat !== undefined) {
    fields.lng = 'lat and lng must be sent together';
  }
  if (query.radius !== undefined && !hasPoint) {
    fields.radius = 'radius needs lat and lng';
  }
  if (query.sort === 'distance' && !hasPoint) {
    fields.sort = 'sort=distance needs lat and lng';
  }
  if (
    query.priceMin !== undefined &&
    query.priceMax !== undefined &&
    query.priceMin > query.priceMax
  ) {
    fields.priceMax = 'priceMax must not be below priceMin';
  }

  return Object.keys(fields).length > 0 ? fields : null;
}
