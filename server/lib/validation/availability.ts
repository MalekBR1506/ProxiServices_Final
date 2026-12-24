import { z } from 'zod';

import { text } from './auth';

// Input rules of the weekly availability and of the time off of a provider. Errors are turned into
// the contract shape by validationError in lib/api-error.ts (a field of a list is named like
// `availability.2.endMinute`).

export const MINUTES_PER_DAY = 1440;
export const REASON_MAX = 200;
// A week has 7 days, and each weekday can appear only once.
const WEEKDAYS = 7;

const integer = (min: number, max: number) =>
  z
    .number({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a number') })
    .int('Must be a whole number')
    .min(min, `Must be between ${min} and ${max}`)
    .max(max, `Must be between ${min} and ${max}`);

// One opening interval of one weekday, in minutes since midnight (9:00 is 540, the end of the day is
// 1440). weekday: 0 to 6.
const intervalSchema = z
  .object({
    weekday: integer(0, WEEKDAYS - 1),
    startMinute: integer(0, MINUTES_PER_DAY - 1),
    endMinute: integer(1, MINUTES_PER_DAY),
  })
  .superRefine((interval, context) => {
    if (interval.startMinute >= interval.endMinute) {
      context.addIssue({
        code: 'custom',
        path: ['endMinute'],
        message: 'Must be after startMinute',
      });
    }
  });

// PUT of the whole week: the list replaces the old one. An empty list is allowed (no opening hours).
export const availabilitySchema = z
  .object({
    availability: z
      .array(intervalSchema, {
        error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a list'),
      })
      .max(WEEKDAYS, `Must have at most ${WEEKDAYS} items`),
  })
  .superRefine((body, context) => {
    const seen = new Set<number>();
    body.availability.forEach((interval, index) => {
      if (seen.has(interval.weekday)) {
        context.addIssue({
          code: 'custom',
          path: ['availability', index, 'weekday'],
          message: 'Each weekday can appear only once',
        });
      }
      seen.add(interval.weekday);
    });
  });

export type AvailabilityInput = z.infer<typeof availabilitySchema>;

const dateTime = () =>
  text().pipe(
    z.iso
      .datetime({
        offset: true,
        error: 'Must be an ISO 8601 date and time, like 2026-12-20T08:00:00Z',
      })
      .transform((value) => new Date(value)),
  );

// A time off: from < to, an optional reason.
export const timeOffSchema = z
  .object({
    from: dateTime(),
    to: dateTime(),
    reason: text().trim().max(REASON_MAX, `Must be at most ${REASON_MAX} characters`).optional(),
  })
  .superRefine((timeOff, context) => {
    // A field that is not a valid date is already reported: only compare two real dates.
    if (!(timeOff.from instanceof Date) || !(timeOff.to instanceof Date)) return;
    if (timeOff.from.getTime() >= timeOff.to.getTime()) {
      context.addIssue({ code: 'custom', path: ['to'], message: 'Must be after from' });
    }
  });

export type TimeOffInput = z.infer<typeof timeOffSchema>;

// The id of a time off in the path. An id that is empty or too long can not exist (it is a 404).
export const timeOffIdSchema = z.string().min(1).max(64);
