import { z } from 'zod';

import { NEED_GOVERNORATES } from '@/lib/unmet-needs/governorates';
import { KEYWORD_MAX_LENGTH } from '@/lib/unmet-needs/normalize';

// Input rules of POST /api/needs (docs/api-contract.md, "Unmet needs").
export const NEED_MAX_LENGTH = 200;

export const createNeedSchema = z.strictObject({
  // What the client looked for, in their own words (kept as written).
  text: z
    .string()
    .trim()
    .min(1, 'Must not be empty')
    .max(NEED_MAX_LENGTH, `Must be at most ${NEED_MAX_LENGTH} characters`),
  // The word the chatbot found, when it gives one. Otherwise the server takes it from the text.
  keyword: z
    .string()
    .trim()
    .min(1, 'Must not be empty')
    .max(KEYWORD_MAX_LENGTH, `Must be at most ${KEYWORD_MAX_LENGTH} characters`)
    .nullish(),
  // One of the 24 governorates, written in French.
  governorate: z
    .enum(NEED_GOVERNORATES, { message: 'Must be one of the 24 governorates' })
    .nullish(),
});

export type CreateNeedInput = z.infer<typeof createNeedSchema>;
