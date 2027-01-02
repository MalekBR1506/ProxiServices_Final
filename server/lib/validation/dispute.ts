import { z } from 'zod';

import type { ReportOutcome } from '../../app/generated/prisma/client';
import { NOTE_MAX } from './report';

// Input rules of the case file routes: the answer of the reported person and the decision of the admin
// (docs/api-contract.md, "Report response" and "Report decision"). Errors are turned into the contract
// shape by validationError in lib/api-error.ts.

const MAX_ID_LENGTH = 64;

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

const id = () =>
  text().min(1, 'Required').max(MAX_ID_LENGTH, `Must be at most ${MAX_ID_LENGTH} characters`);

// The id of a report in a path or a query.
export const caseReportIdSchema = id();

export const RESPONSE_MIN = 10;
export const RESPONSE_MAX = 1000;
export const RESPONSE_PHOTOS_MAX = 3;
const PHOTO_URL_MAX = 500;

// POST /api/reports/[id]/response. The person is the logged-in user, never a value of the body.
// Photos are the urls given by the upload route, at most 3 (an absolute https url or a path of the API).
export const reportResponseSchema = z.object({
  text: text()
    .trim()
    .min(RESPONSE_MIN, `Must be at least ${RESPONSE_MIN} characters`)
    .max(RESPONSE_MAX, `Must be at most ${RESPONSE_MAX} characters`),
  photos: z
    .array(
      text()
        .trim()
        .min(1, 'Required')
        .max(PHOTO_URL_MAX, `Must be at most ${PHOTO_URL_MAX} characters`)
        .regex(/^(https:\/\/|\/)/, 'Must be an https url or a path'),
      { error: 'Must be a list of urls' },
    )
    .max(RESPONSE_PHOTOS_MAX, `At most ${RESPONSE_PHOTOS_MAX} photos`)
    .optional(),
});

export type ReportResponseInput = z.infer<typeof reportResponseSchema>;

export const REPORT_OUTCOMES = [
  'NO_ACTION',
  'WARNING',
  'CREDIT',
  'SUSPENSION',
] as const satisfies readonly ReportOutcome[];

export const DECISION_REASON_MIN = 5;

// POST /api/admin/reports/[id]/decision. The reason is required for every outcome: both people read
// it. `userId` is who is warned or suspended; it defaults to the person the report is about, and must
// be the client or the provider of the booking (the admin can turn a false report against its author).
export const decisionSchema = z.object({
  outcome: z.enum(REPORT_OUTCOMES, {
    error: (issue) =>
      issue.input === undefined ? 'Required' : 'Must be NO_ACTION, WARNING, CREDIT or SUSPENSION',
  }),
  reason: text()
    .trim()
    .min(DECISION_REASON_MIN, `Must be at least ${DECISION_REASON_MIN} characters`)
    .max(NOTE_MAX, `Must be at most ${NOTE_MAX} characters`),
  userId: id().optional(),
});

export type DecisionInput = z.infer<typeof decisionSchema>;

// GET /api/admin/bookings/[id]/evidence?reportId=
export const evidenceQuerySchema = z.object({ reportId: id() });
