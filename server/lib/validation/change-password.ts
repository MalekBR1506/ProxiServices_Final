import { z } from 'zod';

import { languageField, password } from './auth';

// Input rules of the change password route (docs/api-contract.md). The new password follows the same
// rules as the registration. The current one is only required: whether it is right is checked against
// the stored hash, and an old password must never be refused for breaking a newer rule.
export const changePasswordSchema = z.object({
  currentPassword: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') })
    .min(1, 'Required'),
  newPassword: password,
  // The language of the alert e-mail sent after the change; French when the app does not say.
  language: languageField,
});

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
