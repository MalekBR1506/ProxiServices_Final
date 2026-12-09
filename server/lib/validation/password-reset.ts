import { z } from 'zod';

import { email, password } from './auth';

// Input rules of the forgot password and reset password routes (docs/api-contract.md). The new
// password follows the same rules as the registration.

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

// The language of the email that carries the code. The app sends its own language; French by default.
export const MAIL_LANGUAGES = ['fr', 'ar', 'en'] as const;

export const forgotPasswordSchema = z.object({
  email,
  language: z.enum(MAIL_LANGUAGES, { error: 'Must be fr, ar or en' }).optional().default('fr'),
});

// Only the shape of the code is checked here (a message about the format tells nothing about the
// account). Whether the code is right is answered with INVALID_CODE, the same for every reason.
export const resetPasswordSchema = z.object({
  email,
  code: text().regex(/^\d{6}$/, 'Must be the 6 digits of the code'),
  newPassword: password,
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
