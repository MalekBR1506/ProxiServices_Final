import { z } from 'zod';

import type { WarningSeverity } from '../../app/generated/prisma/client';
import { NOTE_MAX, REPORT_REASONS } from './report';

// Input rules of the warning routes (docs/api-contract.md, "Warnings"). Errors are turned into the
// contract shape by validationError in lib/api-error.ts.

// Typed against the Prisma enum, so a value that does not exist is a type error.
export const WARNING_SEVERITIES = [
  'NORMAL',
  'SERIOUS',
] as const satisfies readonly WarningSeverity[];

const MAX_ID_LENGTH = 64;

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

const id = () =>
  text().min(1, 'Required').max(MAX_ID_LENGTH, `Must be at most ${MAX_ID_LENGTH} characters`);

// The id of a user in the path. An empty or absurdly long id can not exist.
export const userIdSchema = id();

// POST /api/admin/users/[id]/warnings. A warning always comes from a report. Whatever else the body
// contains (adminId, createdAt, userId...) is ignored: the admin is the logged-in user.
export const createWarningSchema = z.object({
  reportId: id(),
  reason: z.enum(REPORT_REASONS, {
    error: (issue) =>
      issue.input === undefined
        ? 'Required'
        : 'Must be NO_SHOW, QUALITY, PRICE, BEHAVIOUR or OTHER',
  }),
  severity: z
    .enum(WARNING_SEVERITIES, { error: 'Must be NORMAL or SERIOUS' })
    .optional()
    .default('NORMAL'),
  note: text().trim().max(NOTE_MAX, `Must be at most ${NOTE_MAX} characters`).optional(),
});

export type CreateWarningInput = z.infer<typeof createWarningSchema>;

// DELETE /api/admin/users/[id]/suspension: an optional note for the admin log.
export const liftSuspensionSchema = z.object({
  note: text().trim().max(NOTE_MAX, `Must be at most ${NOTE_MAX} characters`).optional(),
});
