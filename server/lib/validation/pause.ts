import { z } from 'zod';

// Input rules of PUT /api/provider/pause (docs/api-contract.md, "Provider pause"). Errors are turned
// into the contract shape by validationError in lib/api-error.ts.

// The longest pause with an end date. "Until I come back" has no end date: `until` null or left out.
export const MAX_PAUSE_DAYS = 365;
const DAY_MS = 24 * 60 * 60 * 1000;

// An ISO 8601 date and time (an offset such as +01:00 is accepted), turned into a Date.
const isoDate = z
  .string({ error: 'Must be a string' })
  .pipe(z.iso.datetime({ offset: true, error: 'Must be a valid ISO 8601 date' }))
  .transform((value) => new Date(value));

// `now` is a parameter so the tests can fix it. The end date must be in the future, and at most
// MAX_PAUSE_DAYS days away.
export function pauseSchema(now: Date) {
  return z.object({
    until: isoDate
      .refine((date) => date.getTime() > now.getTime(), 'Must be in the future')
      .refine(
        (date) => date.getTime() <= now.getTime() + MAX_PAUSE_DAYS * DAY_MS,
        `Must be at most ${MAX_PAUSE_DAYS} days away`,
      )
      .nullable()
      .optional(),
  });
}

export type PauseInput = z.infer<ReturnType<typeof pauseSchema>>;
