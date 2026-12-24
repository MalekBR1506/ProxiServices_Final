import { z } from 'zod';

import { text } from './auth';

// The query of GET /api/providers/{id}/slots: ?date=YYYY-MM-DD, a day that exists in the calendar
// (2026-02-30 is refused). It is the day in Tunis.
function isCalendarDate(value: string): boolean {
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

export const slotsQuerySchema = z.object({
  date: text()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Must be a date like 2026-12-20')
    .refine(isCalendarDate, 'Must be a real date'),
});
