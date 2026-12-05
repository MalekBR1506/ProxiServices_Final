import { z } from 'zod';

import type { ProviderStatus } from '../../app/generated/prisma/client';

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

// PATCH /api/admin/providers/[id]  { "action": "approve" | "suspend" }
export const providerActionSchema = z.object({
  action: z.enum(PROVIDER_ACTIONS, {
    error: (issue) => (issue.input === undefined ? 'Required' : 'Must be approve or suspend'),
  }),
});

// The id of a provider profile. An id that is empty or absurdly long can not exist: the route
// answers 404 for it, like for any unknown id.
export const providerIdSchema = z.string().min(1).max(64);
