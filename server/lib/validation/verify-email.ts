import { z } from 'zod';

import { languageField } from './auth';

// Input rules of the verify email and resend code routes (docs/api-contract.md).

const text = () =>
  z.string({ error: (issue) => (issue.input === undefined ? 'Required' : 'Must be a string') });

// Only the shape of the code is checked here. Whether it is right is answered with INVALID_CODE.
export const verifyEmailSchema = z.object({
  code: text().regex(/^\d{6}$/, 'Must be the 6 digits of the code'),
});

export const resendCodeSchema = z.object({ language: languageField });
