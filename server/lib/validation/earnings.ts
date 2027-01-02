import { z } from 'zod';

import { PERIODS } from '../provider-earnings/aggregate';

// GET /api/provider/earnings?period=day|week|month|all (docs/api-contract.md, "Provider earnings").
// Without a period the answer is for "all".
export const earningsQuerySchema = z.object({
  period: z.enum(PERIODS, { error: 'Must be day, week, month or all' }).default('all'),
});
