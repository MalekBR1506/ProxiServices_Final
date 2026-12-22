import { describe, expect, it } from 'vitest';

import { EMPTY_SETUP, buildSetupView, type SetupRow } from '@/lib/provider-setup/rules';
import { setupUpdateSchema } from '@/lib/validation/provider-setup';

const done: SetupRow = {
  ...EMPTY_SETUP,
  tradesStatus: 'DONE',
  zoneStatus: 'DONE',
  availabilityStatus: 'DONE',
};

describe('buildSetupView', () => {
  it('is not complete when the wizard was never started', () => {
    const view = buildSetupView(null);
    expect(view.setupComplete).toBe(false);
    expect(view.requiredDone).toBe(0);
    expect(view.requiredTotal).toBe(3);
    expect(view.currentStep).toBe('TRADES');
    expect(view.steps.map((s) => s.step)).toEqual([
      'TRADES',
      'ZONE',
      'AVAILABILITY',
      'PHOTO_BIO',
      'SERVICES_PRICES',
    ]);
    expect(view.steps.filter((s) => s.required).map((s) => s.step)).toEqual([
      'TRADES',
      'ZONE',
      'AVAILABILITY',
    ]);
  });

  it('is complete when the 3 required steps are done, even with optional steps skipped', () => {
    const view = buildSetupView({
      ...done,
      photoBioStatus: 'SKIPPED',
      servicesPricesStatus: 'SKIPPED',
      currentStep: 'SERVICES_PRICES',
    });
    expect(view.setupComplete).toBe(true);
    expect(view.skippedSteps).toEqual(['PHOTO_BIO', 'SERVICES_PRICES']);
  });

  it('is not complete when one required step is missing', () => {
    const view = buildSetupView({ ...done, zoneStatus: 'PENDING', photoBioStatus: 'DONE' });
    expect(view.setupComplete).toBe(false);
    expect(view.requiredDone).toBe(2);
  });
});

describe('setupUpdateSchema', () => {
  it('accepts a partial update', () => {
    expect(
      setupUpdateSchema.safeParse({ steps: { trades: 'DONE' }, currentStep: 'ZONE' }).success,
    ).toBe(true);
    expect(setupUpdateSchema.safeParse({ currentStep: 'PHOTO_BIO' }).success).toBe(true);
    expect(setupUpdateSchema.safeParse({ steps: { photoBio: 'SKIPPED' } }).success).toBe(true);
  });

  it('refuses an empty body', () => {
    expect(setupUpdateSchema.safeParse({}).success).toBe(false);
    expect(setupUpdateSchema.safeParse({ steps: {} }).success).toBe(false);
  });

  it('refuses to skip a required step', () => {
    for (const key of ['trades', 'zone', 'availability']) {
      expect(setupUpdateSchema.safeParse({ steps: { [key]: 'SKIPPED' } }).success).toBe(false);
    }
  });

  it('refuses unknown fields, steps and statuses', () => {
    expect(setupUpdateSchema.safeParse({ setupComplete: true }).success).toBe(false);
    expect(setupUpdateSchema.safeParse({ steps: { nope: 'DONE' } }).success).toBe(false);
    expect(setupUpdateSchema.safeParse({ steps: { trades: 'FINISHED' } }).success).toBe(false);
    expect(setupUpdateSchema.safeParse({ currentStep: 'NOPE' }).success).toBe(false);
  });
});
