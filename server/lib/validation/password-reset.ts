import { z } from 'zod';

import { email, languageField, password } from './auth';

// Input rules of the forgot password and reset password routes (docs/api-contract.md). The new
// password follows the same rules as the registration.

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

export const forgotPasswordSchema = z.object({
  email,
  language: languageField,
});

// Only the shape of the code is checked here (a message about the format tells nothing about the
// account). Whether the code is right is answered with INVALID_CODE, the same for every reason.
export const resetPasswordSchema = z.object({
  email,
  code: text().regex(/^\d{6}$/, 'Must be the 6 digits of the code'),
  newPassword: password,
});

export const checkResetCodeSchema = resetPasswordSchema.pick({ email: true, code: true });

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
