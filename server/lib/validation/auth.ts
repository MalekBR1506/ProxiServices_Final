import { z } from 'zod';

import type { Role } from '../../app/generated/prisma/client';

// Input rules of the auth routes (docs/api-contract.md). Errors are turned into the contract shape
// ({ error: { code: 'VALIDATION_ERROR', message, fields } }) by validationError in lib/api-error.ts.

// bcrypt only uses the first 72 bytes of a password (see lib/auth/password.ts), so a longer password
// would be silently cut. The limit is in bytes, not characters: "é" or an Arabic letter is 2 bytes.
export const MAX_PASSWORD_BYTES = 72;

// A missing field says "Required" (like the examples of the contract), any other wrong type says so.
export const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

// Roles that can register. Typed against the Prisma enum; there is no ADMIN role yet.
const ROLES = ['CLIENT', 'PROVIDER'] as const satisfies readonly Role[];

// Lowercased so that "Client@ProxiService.tn" and "client@proxiservice.tn" are the same account
// (the seed stores lowercase emails).
const email = text()
  .trim()
  .toLowerCase()
  .max(254, 'Must be at most 254 characters')
  .pipe(z.email('Must be a valid email address'));

// Tunisian numbers have 8 digits and start with 2 to 9. They may be written with or without +216, and
// with spaces, dots or dashes. The result is always "+216" and the 8 digits, like in the seed.
// Shared with the provider profile (lib/validation/provider.ts): one rule for every phone number.
export const phone = text()
  .transform((value) => value.replaceAll(/[\s.-]/g, ''))
  .pipe(
    z
      .string()
      .regex(
        /^(\+216)?[2-9]\d{7}$/,
        'Must be a Tunisian phone number: 8 digits (for example 22 123 456), with or without +216',
      ),
  )
  .transform((value) => `+216${value.slice(-8)}`);

// Not trimmed: spaces are part of a password.
const password = text()
  .min(8, 'Must be at least 8 characters')
  .refine((value) => /\p{L}/u.test(value), 'Must contain at least one letter')
  .refine((value) => /\p{Nd}/u.test(value), 'Must contain at least one digit')
  .refine(
    (value) => byteLength(value) <= MAX_PASSWORD_BYTES,
    `Must be at most ${MAX_PASSWORD_BYTES} bytes (a letter with an accent or an Arabic letter counts for 2)`,
  );

export const registerSchema = z.object({
  name: text()
    .trim()
    .min(2, 'Must be at least 2 characters')
    .max(60, 'Must be at most 60 characters'),
  email,
  phone,
  password,
  role: z.enum(ROLES, {
    error: (issue) => (issue.input === undefined ? 'Required' : 'Must be CLIENT or PROVIDER'),
  }),
  // The user accepts the terms of use and the privacy policy (docs/legal). The field is optional for now,
  // so that the app of today (which does not send it yet) can still register: then termsAcceptedAt stays
  // null. When it is sent, only `true` is accepted: `false` or any other value is a 400, and the date is
  // saved on the user (termsAcceptedAt).
  acceptTerms: z
    .literal(true, { error: 'You must accept the terms and the privacy policy' })
    .optional(),
});

// Login only checks that something was sent: it must not tell what the register rules are. The size
// limit is the same as at registration, because bcrypt would cut a longer password.
export const loginSchema = z.object({
  email,
  password: text()
    .min(1, 'Required')
    .refine(
      (value) => byteLength(value) <= MAX_PASSWORD_BYTES,
      `Must be at most ${MAX_PASSWORD_BYTES} bytes`,
    ),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
