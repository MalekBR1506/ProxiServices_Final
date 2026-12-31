import { z } from 'zod';

import type { ReportReason, ReportStatus } from '../../app/generated/prisma/client';

// Input rules of the report routes (docs/api-contract.md, "Reports"). Errors are turned into the
// contract shape ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in
// lib/api-error.ts.

// Typed against the Prisma enums, so a value that does not exist is a type error.
export const REPORT_REASONS = [
  'NO_SHOW',
  'QUALITY',
  'PRICE',
  'BEHAVIOUR',
  'OTHER',
] as const satisfies readonly ReportReason[];

export const REPORT_STATUSES = [
  'OPEN',
  'IN_REVIEW',
  'RESOLVED',
  'REJECTED',
] as const satisfies readonly ReportStatus[];

// The statuses an admin can ask for. OPEN is not one of them: a report starts as OPEN and never goes
// back to it.
export const REQUESTABLE_STATUSES = [
  'IN_REVIEW',
  'RESOLVED',
  'REJECTED',
] as const satisfies readonly ReportStatus[];

export type RequestableStatus = (typeof REQUESTABLE_STATUSES)[number];

// The same limits as the description of a booking (text only: a report has no photo).
export const DESCRIPTION_MIN = 10;
export const DESCRIPTION_MAX = 1000;
// The note of an admin, kept in the admin log.
export const NOTE_MAX = 500;

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

// The id of a booking or of a report. An empty or absurdly long id can not exist.
const MAX_ID_LENGTH = 64;

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

const id = () =>
  text().min(1, 'Required').max(MAX_ID_LENGTH, `Must be at most ${MAX_ID_LENGTH} characters`);

// POST /api/reports. Whatever else the body contains (status, reporterId, id...) is ignored: the
// author is the logged-in user and the status always starts as OPEN.
export const createReportSchema = z.object({
  bookingId: id(),
  reason: z.enum(REPORT_REASONS, {
    error: (issue) =>
      issue.input === undefined
        ? 'Required'
        : 'Must be NO_SHOW, QUALITY, PRICE, BEHAVIOUR or OTHER',
  }),
  description: text()
    .trim()
    .min(DESCRIPTION_MIN, `Must be at least ${DESCRIPTION_MIN} characters`)
    .max(DESCRIPTION_MAX, `Must be at most ${DESCRIPTION_MAX} characters`),
});

export type CreateReportInput = z.infer<typeof createReportSchema>;

// A query parameter arrives as text: only a plain whole number is accepted ("abc", "0", "-1" and
// "1.5" are refused).
const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// GET /api/reports/mine?page=&limit=
export const myReportsQuerySchema = z.object({
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type MyReportsQuery = z.infer<typeof myReportsQuerySchema>;

// GET /api/admin/reports?status=&q=&page=&limit=
export const adminReportsQuerySchema = z.object({
  status: z
    .enum(REPORT_STATUSES, { error: 'Must be OPEN, IN_REVIEW, RESOLVED or REJECTED' })
    .optional(),
  // A part of a booking number ("DPN-26-000123", "26-000123", "000123"): only the reports of the bookings
  // whose number contains it are listed. A number only has capitals, digits and dashes: any other character
  // is dropped (so "%" and "_" never act as wildcards of the search), and a search that is empty after that
  // is no search.
  q: z
    .string()
    .trim()
    .max(16, 'Must be at most 16 characters')
    .transform((value) => value.replaceAll(/[^A-Za-z0-9-]/g, ''))
    .transform((value) => (value === '' ? undefined : value))
    .optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type AdminReportsQuery = z.infer<typeof adminReportsQuerySchema>;

// PATCH /api/admin/reports/[id]  { "status": "IN_REVIEW" | "RESOLVED" | "REJECTED", "adminNote"?: string }
export const reportStatusSchema = z.object({
  status: z.enum(REQUESTABLE_STATUSES, {
    error: (issue) =>
      issue.input === undefined ? 'Required' : 'Must be IN_REVIEW, RESOLVED or REJECTED',
  }),
  // A note of only spaces is no note: the previous one is kept.
  adminNote: text()
    .trim()
    .max(NOTE_MAX, `Must be at most ${NOTE_MAX} characters`)
    .transform((note) => note || undefined)
    .optional(),
});

export type ReportStatusInput = z.infer<typeof reportStatusSchema>;

// The id of a report in the URL. An id that is empty or absurdly long can not exist: the route
// answers 404 for it, like for any unknown id.
export const reportIdSchema = z.string().min(1).max(MAX_ID_LENGTH);
