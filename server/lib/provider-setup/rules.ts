// Rules of the provider set-up wizard (docs/api-contract.md, "Provider set-up"). Pure functions: the
// database is read and written in service.ts.

export const SETUP_STEPS = [
  'TRADES',
  'ZONE',
  'AVAILABILITY',
  'PHOTO_BIO',
  'SERVICES_PRICES',
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export type SetupStepStatus = 'PENDING' | 'DONE' | 'SKIPPED';

// The three steps that must be done before the provider shows up in the search. The other two can
// be skipped.
export const REQUIRED_STEPS: readonly SetupStep[] = ['TRADES', 'ZONE', 'AVAILABILITY'];

export function isRequired(step: SetupStep): boolean {
  return REQUIRED_STEPS.includes(step);
}

// The shape of a ProviderSetup row, as far as these rules need it.
export type SetupRow = {
  currentStep: SetupStep;
  tradesStatus: SetupStepStatus;
  zoneStatus: SetupStepStatus;
  availabilityStatus: SetupStepStatus;
  photoBioStatus: SetupStepStatus;
  servicesPricesStatus: SetupStepStatus;
};

export type SetupView = {
  steps: { step: SetupStep; required: boolean; status: SetupStepStatus }[];
  currentStep: SetupStep;
  skippedSteps: SetupStep[];
  requiredDone: number;
  requiredTotal: number;
  setupComplete: boolean;
};

export function statusOf(row: SetupRow, step: SetupStep): SetupStepStatus {
  switch (step) {
    case 'TRADES':
      return row.tradesStatus;
    case 'ZONE':
      return row.zoneStatus;
    case 'AVAILABILITY':
      return row.availabilityStatus;
    case 'PHOTO_BIO':
      return row.photoBioStatus;
    case 'SERVICES_PRICES':
      return row.servicesPricesStatus;
  }
}

// A provider who never started the wizard has no row: every step is pending.
export const EMPTY_SETUP: SetupRow = {
  currentStep: 'TRADES',
  tradesStatus: 'PENDING',
  zoneStatus: 'PENDING',
  availabilityStatus: 'PENDING',
  photoBioStatus: 'PENDING',
  servicesPricesStatus: 'PENDING',
};

// setupComplete: the three required steps are DONE. Skipped optional steps do not matter.
export function buildSetupView(row: SetupRow | null): SetupView {
  const source = row ?? EMPTY_SETUP;
  const steps = SETUP_STEPS.map((step) => ({
    step,
    required: isRequired(step),
    status: statusOf(source, step),
  }));
  const requiredDone = steps.filter((s) => s.required && s.status === 'DONE').length;
  return {
    steps,
    currentStep: source.currentStep,
    skippedSteps: steps.filter((s) => s.status === 'SKIPPED').map((s) => s.step),
    requiredDone,
    requiredTotal: REQUIRED_STEPS.length,
    setupComplete: requiredDone === REQUIRED_STEPS.length,
  };
}
