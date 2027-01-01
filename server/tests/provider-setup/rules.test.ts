import { describe, expect, it } from 'vitest';

import {
  EMPTY_SETUP,
  buildSetupView,
  withExistingData,
  type SetupRow,
} from '@/lib/provider-setup/rules';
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

describe('withExistingData', () => {
  const nothing = { categoryCount: 0, delegation: '', availabilityCount: 0 };
  const everything = { categoryCount: 2, delegation: 'Ariana', availabilityCount: 5 };

  it('does not change a provider that has nothing', () => {
    expect(withExistingData(null, nothing)).toEqual(EMPTY_SETUP);
    expect(buildSetupView(withExistingData(null, nothing)).setupComplete).toBe(false);
  });

  it('sets up a provider that has a trade, a zone and hours, with or without a row', () => {
    expect(buildSetupView(withExistingData(null, everything)).setupComplete).toBe(true);
    expect(buildSetupView(withExistingData(EMPTY_SETUP, everything)).setupComplete).toBe(true);
  });

  it('needs the three: one missing keeps the wizard, and it opens at the first one missing', () => {
    for (const missing of ['categoryCount', 'delegation', 'availabilityCount'] as const) {
      const data = { ...everything, [missing]: missing === 'delegation' ? '  ' : 0 };
      expect(buildSetupView(withExistingData(null, data)).setupComplete).toBe(false);
    }
    expect(withExistingData(null, { ...everything, availabilityCount: 0 }).currentStep).toBe(
      'AVAILABILITY',
    );
    expect(withExistingData(null, { ...everything, categoryCount: 0 }).currentStep).toBe('TRADES');
  });

  it('keeps the saved step of a row, and never changes a DONE or SKIPPED step', () => {
    const row: SetupRow = { ...EMPTY_SETUP, currentStep: 'ZONE', photoBioStatus: 'SKIPPED' };
    const merged = withExistingData(row, { ...everything, availabilityCount: 0 });
    expect(merged.currentStep).toBe('ZONE');
    expect(merged.photoBioStatus).toBe('SKIPPED');
    expect(merged.tradesStatus).toBe('DONE');
    expect(merged.availabilityStatus).toBe('PENDING');
  });
});
