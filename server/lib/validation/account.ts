import { z } from 'zod';

// Body of DELETE /api/account. Only "something was sent": the password is checked against the stored
// hash, not against the rules of a new password (an old account may have an older rule). Not trimmed:
// spaces are part of a password.
export const deleteAccountSchema = z.object({
  password: z
    .string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') })
    .min(1, 'Required'),
});
