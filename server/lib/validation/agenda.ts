import { z } from 'zod';

import { text } from './auth';

// The query of GET /api/provider/agenda: ?month=YYYY-MM, the calendar month in Tunis (2026-12).
export const agendaQuerySchema = z.object({
  month: text()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Must be a month like 2026-12')
    .refine((value) => {
      const year = Number(value.slice(0, 4));
      return year >= 2000 && year <= 2100;
    }, 'Must be a year between 2000 and 2100'),
});
