import { z } from 'zod';

import { SETUP_STEPS, isRequired, type SetupStep } from '@/lib/provider-setup/rules';

// Input rules of PATCH /api/provider/setup (docs/api-contract.md, "Provider set-up").

export const STEP_KEYS = {
  trades: 'TRADES',
  zone: 'ZONE',
  availability: 'AVAILABILITY',
  photoBio: 'PHOTO_BIO',
  servicesPrices: 'SERVICES_PRICES',
} as const satisfies Record<string, SetupStep>;

const status = z.enum(['PENDING', 'DONE', 'SKIPPED'], {
  error: 'Must be PENDING, DONE or SKIPPED',
});

export const setupUpdateSchema = z
  .strictObject({
    steps: z
      .strictObject({
        trades: status.optional(),
        zone: status.optional(),
        availability: status.optional(),
        photoBio: status.optional(),
        servicesPrices: status.optional(),
      })
      .optional(),
    currentStep: z.enum(SETUP_STEPS, { error: 'Unknown step' }).optional(),
  })
  .superRefine((value, ctx) => {
    const sent = Object.values(value.steps ?? {}).filter((s) => s !== undefined).length;
    if (sent === 0 && value.currentStep === undefined) {
      ctx.addIssue({ code: 'custom', message: 'Send at least one field' });
    }
    // The three required steps can not be skipped.
    for (const [key, step] of Object.entries(STEP_KEYS)) {
      if (isRequired(step) && value.steps?.[key as keyof typeof STEP_KEYS] === 'SKIPPED') {
        ctx.addIssue({
          code: 'custom',
          path: ['steps', key],
          message: 'A required step can not be skipped',
        });
      }
    }
  });

export type SetupUpdateInput = z.infer<typeof setupUpdateSchema>;
