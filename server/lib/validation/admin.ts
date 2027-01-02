import { z } from 'zod';

import type { AdminTargetType, ProviderStatus } from '../../app/generated/prisma/client';

// Input rules of the admin routes (docs/api-contract.md, "Admin"). Errors are turned into the
// contract shape ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in
// lib/api-error.ts.

// Typed against the Prisma enum, so a status that does not exist is a type error.
export const PROVIDER_STATUSES = [
  'PENDING',
  'APPROVED',
  'SUSPENDED',
] as const satisfies readonly ProviderStatus[];

export const PROVIDER_ACTIONS = ['approve', 'suspend'] as const;
export type ProviderAction = (typeof PROVIDER_ACTIONS)[number];

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

// A query parameter arrives as text: only a plain whole number is accepted ("abc", "0", "-1" and
// "1.5" are refused).
const wholeNumber = z
  .string()
  .regex(/^[1-9]\d*$/, 'Must be an integer of 1 or more')
  .transform(Number);

// GET /api/admin/providers?status=&page=&limit=
export const adminProvidersQuerySchema = z.object({
  status: z.enum(PROVIDER_STATUSES, { error: 'Must be PENDING, APPROVED or SUSPENDED' }).optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type AdminProvidersQuery = z.infer<typeof adminProvidersQuerySchema>;

// Typed against the Prisma enum too.
export const LOG_TARGET_TYPES = [
  'PROVIDER',
  'REPORT',
  'CHAT_MESSAGE',
  'USER',
] as const satisfies readonly AdminTargetType[];

// GET /api/admin/log?page=&limit=&targetType=&targetId=
export const adminLogQuerySchema = z.object({
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
  targetType: z
    .enum(LOG_TARGET_TYPES, { error: 'Must be PROVIDER, REPORT, CHAT_MESSAGE or USER' })
    .optional(),
  // The id of what the admin acted on; an id that is empty or absurdly long can not exist.
  targetId: z
    .string()
    .min(1, 'Must not be empty')
    .max(64, 'Must be at most 64 characters')
    .optional(),
});

export type AdminLogQuery = z.infer<typeof adminLogQuerySchema>;

// PATCH /api/admin/providers/[id]  { "action": "approve" | "suspend" }
export const providerActionSchema = z.object({
  action: z.enum(PROVIDER_ACTIONS, {
    error: (issue) => (issue.input === undefined ? 'Required' : 'Must be approve or suspend'),
  }),
});

// The id of a provider profile. An id that is empty or absurdly long can not exist: the route
// answers 404 for it, like for any unknown id.
export const providerIdSchema = z.string().min(1).max(64);

// GET /api/admin/stats?period=7d|30d|12m. Without `period`: 7d. Any other value (an empty one
// included) is a 400.
export const STATS_PERIODS = ['7d', '30d', '12m'] as const;
export type StatsPeriod = (typeof STATS_PERIODS)[number];

export const statsQuerySchema = z.object({
  period: z
    .enum(STATS_PERIODS, { error: () => 'Must be 7d, 30d or 12m' })
    .optional()
    .default('7d'),
});
