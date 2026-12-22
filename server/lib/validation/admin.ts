import { z } from 'zod';

import type {
  AdminTargetType,
  ProviderStatus,
  TradeRequestStatus,
} from '../../app/generated/prisma/client';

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
  'TRADE_REQUEST',
] as const satisfies readonly AdminTargetType[];

// GET /api/admin/log?page=&limit=&targetType=&targetId=
export const adminLogQuerySchema = z.object({
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
  targetType: z
    .enum(LOG_TARGET_TYPES, { error: 'Must be PROVIDER, REPORT, CHAT_MESSAGE or TRADE_REQUEST' })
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

// ---------- Trade requests ----------

export const TRADE_REQUEST_STATUSES = [
  'PENDING',
  'ACCEPTED',
  'REFUSED',
] as const satisfies readonly TradeRequestStatus[];

// GET /api/admin/trade-requests?status=&page=&limit=
export const adminTradeRequestsQuerySchema = z.object({
  status: z
    .enum(TRADE_REQUEST_STATUSES, { error: 'Must be PENDING, ACCEPTED or REFUSED' })
    .optional(),
  page: wholeNumber.optional(),
  limit: wholeNumber.pipe(z.number().max(MAX_LIMIT, `Must be at most ${MAX_LIMIT}`)).optional(),
});

export type AdminTradeRequestsQuery = z.infer<typeof adminTradeRequestsQuerySchema>;

export const REASON_MIN = 3;
export const REASON_MAX = 500;

const name = () =>
  z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a text') })
    .trim()
    .min(2, 'Must be at least 2 characters')
    .max(60, 'Must be at most 60 characters');

// The trade an accepted request becomes. The slug is the key (lower case words joined by "-", like the
// slugs of the list); when a category with this slug exists it is used as it is.
const categorySchema = z.object({
  slug: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a text') })
    .trim()
    .min(2, 'Must be at least 2 characters')
    .max(40, 'Must be at most 40 characters')
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Must be lower case words and digits joined by "-"'),
  nameFr: name(),
  nameAr: name(),
  nameEn: name(),
  // An Ionicons name, like the icons of the other categories.
  icon: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a text') })
    .trim()
    .min(1, 'Required')
    .max(40, 'Must be at most 40 characters')
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Must be an Ionicons name, like "leaf"'),
});

// PATCH /api/admin/trade-requests/[id]
//   { "status": "ACCEPTED", "category": { slug, nameFr, nameAr, nameEn, icon } }
//   { "status": "REFUSED", "reason": "..." }
export const tradeRequestDecisionSchema = z.discriminatedUnion(
  'status',
  [
    z.object({ status: z.literal('ACCEPTED'), category: categorySchema }),
    z.object({
      status: z.literal('REFUSED'),
      reason: z
        .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a text') })
        .trim()
        .min(REASON_MIN, `Must be at least ${REASON_MIN} characters`)
        .max(REASON_MAX, `Must be at most ${REASON_MAX} characters`),
    }),
  ],
  { error: 'Must be ACCEPTED or REFUSED' },
);

export type TradeRequestDecision = z.infer<typeof tradeRequestDecisionSchema>;
