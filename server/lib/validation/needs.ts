import { z } from 'zod';

// Input rules of POST /api/needs (docs/api-contract.md, "Unmet needs").
export const NEED_MAX_LENGTH = 200;
export const GOVERNORATE_MAX_LENGTH = 60;

export const createNeedSchema = z.strictObject({
  // What the client looked for, in their own words (kept as written).
  text: z
    .string()
    .trim()
    .min(1, 'Must not be empty')
    .max(NEED_MAX_LENGTH, `Must be at most ${NEED_MAX_LENGTH} characters`),
  governorate: z
    .string()
    .trim()
    .min(1, 'Must not be empty')
    .max(GOVERNORATE_MAX_LENGTH, `Must be at most ${GOVERNORATE_MAX_LENGTH} characters`)
    .nullish(),
});

export type CreateNeedInput = z.infer<typeof createNeedSchema>;
