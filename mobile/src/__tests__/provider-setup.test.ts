import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  SETUP_STEPS,
  canContinue,
  canSkip,
  firstMissingRequired,
  isLastStep,
  isRequired,
  needsWizard,
  nextStep,
  openingStep,
  parseSetup,
  previousStep,
  progressBody,
  progressPercent,
  stepOnlyBody,
  type SetupFacts,
  type SetupStatus,
  type SetupStep,
} from '@/lib/provider-setup';

function answer(
  statuses: Partial<Record<SetupStep, SetupStatus>>,
  currentStep: SetupStep = 'TRADES',
) {
  return {
    setup: {
      steps: SETUP_STEPS.map((step) => ({
        step,
        required: isRequired(step),
        status: statuses[step] ?? 'PENDING',
      })),
      currentStep,
    },
  };
}

function view(statuses: Partial<Record<SetupStep, SetupStatus>>, currentStep?: SetupStep) {
  const parsed = parseSetup(answer(statuses, currentStep));
  if (parsed === null) throw new Error('the test answer must parse');
  return parsed;
}

const none: SetupFacts = {
  categoryCount: 0,
  delegation: null,
  intervalCount: 0,
  bioTooLong: false,
};

describe('steps and skip rules', () => {
  it('has five steps in order, the first three required', () => {
    expect(SETUP_STEPS).toEqual(['TRADES', 'ZONE', 'AVAILABILITY', 'PHOTO_BIO', 'SERVICES_PRICES']);
    expect(SETUP_STEPS.filter(isRequired)).toEqual(['TRADES', 'ZONE', 'AVAILABILITY']);
  });

  it('lets the provider skip only the two optional steps', () => {
    expect(SETUP_STEPS.filter(canSkip)).toEqual(['PHOTO_BIO', 'SERVICES_PRICES']);
  });

  it('moves forward and back, and knows the last step', () => {
    expect(nextStep('TRADES')).toBe('ZONE');
    expect(nextStep('SERVICES_PRICES')).toBeNull();
    expect(previousStep('ZONE')).toBe('TRADES');
    expect(previousStep('TRADES')).toBeNull();
    expect(isLastStep('SERVICES_PRICES')).toBe(true);
    expect(isLastStep('PHOTO_BIO')).toBe(false);
  });

  it('fills the progress bar by a fifth per step', () => {
    expect(SETUP_STEPS.map(progressPercent)).toEqual([20, 40, 60, 80, 100]);
  });
});

describe('Continuer is allowed only with the data of the step', () => {
  it('needs a trade, a zone and one saved interval', () => {
    expect(canContinue('TRADES', none)).toBe(false);
    expect(canContinue('TRADES', { ...none, categoryCount: 1 })).toBe(true);
    expect(canContinue('ZONE', none)).toBe(false);
    expect(canContinue('ZONE', { ...none, delegation: '' })).toBe(false);
    expect(canContinue('ZONE', { ...none, delegation: 'La Marsa' })).toBe(true);
    expect(canContinue('AVAILABILITY', none)).toBe(false);
    expect(canContinue('AVAILABILITY', { ...none, intervalCount: 2 })).toBe(true);
  });

  it('never blocks the optional steps, except a bio that is too long', () => {
    expect(canContinue('PHOTO_BIO', none)).toBe(true);
    expect(canContinue('PHOTO_BIO', { ...none, bioTooLong: true })).toBe(false);
    expect(canContinue('SERVICES_PRICES', none)).toBe(true);
  });
});

describe('which step opens', () => {
  it('opens a new provider at the first step', () => {
    expect(openingStep(view({}))).toBe('TRADES');
  });

  it('reopens at the step saved by the server', () => {
    expect(openingStep(view({ TRADES: 'DONE', ZONE: 'DONE' }, 'AVAILABILITY'))).toBe(
      'AVAILABILITY',
    );
  });

  it('is open while a required step is missing, closed when the three are done', () => {
    expect(needsWizard(view({ TRADES: 'DONE', ZONE: 'DONE' }))).toBe(true);
    const done = view({ TRADES: 'DONE', ZONE: 'DONE', AVAILABILITY: 'DONE' }, 'PHOTO_BIO');
    expect(done.setupComplete).toBe(true);
    expect(needsWizard(done)).toBe(false);
  });

  it('skipped optional steps do not keep the wizard open', () => {
    const done = view({
      TRADES: 'DONE',
      ZONE: 'DONE',
      AVAILABILITY: 'DONE',
      PHOTO_BIO: 'SKIPPED',
      SERVICES_PRICES: 'SKIPPED',
    });
    expect(needsWizard(done)).toBe(false);
  });

  it('does not lock the provider out without an answer', () => {
    expect(needsWizard(null)).toBe(false);
  });

  it('finds the required step to go back to', () => {
    expect(firstMissingRequired(view({ TRADES: 'DONE', AVAILABILITY: 'DONE' }))).toBe('ZONE');
    expect(
      firstMissingRequired(view({ TRADES: 'DONE', ZONE: 'DONE', AVAILABILITY: 'DONE' })),
    ).toBeNull();
  });
});

describe('what is sent to the server', () => {
  it('marks the step and saves the next one to reopen at', () => {
    expect(progressBody('ZONE', 'DONE')).toEqual({
      steps: { zone: 'DONE' },
      currentStep: 'AVAILABILITY',
    });
    expect(progressBody('PHOTO_BIO', 'SKIPPED')).toEqual({
      steps: { photoBio: 'SKIPPED' },
      currentStep: 'SERVICES_PRICES',
    });
  });

  it('keeps the last step as the saved step at the end', () => {
    expect(progressBody('SERVICES_PRICES', 'DONE')).toEqual({
      steps: { servicesPrices: 'DONE' },
      currentStep: 'SERVICES_PRICES',
    });
  });

  it('only moves the saved step on Retour', () => {
    expect(stepOnlyBody('ZONE')).toEqual({ currentStep: 'ZONE' });
  });
});

describe('the answer of the server', () => {
  it('counts the required steps', () => {
    const parsed = view({ TRADES: 'DONE', ZONE: 'DONE' });
    expect(parsed.requiredDone).toBe(2);
    expect(parsed.requiredTotal).toBe(3);
    expect(parsed.setupComplete).toBe(false);
  });

  it('refuses an answer that is not a set-up', () => {
    expect(parseSetup(null)).toBeNull();
    expect(parseSetup({})).toBeNull();
    expect(parseSetup({ setup: { steps: [], currentStep: 'TRADES' } })).toBeNull();
    expect(parseSetup(answer({}, 'NOPE' as SetupStep))).toBeNull();
    const odd = answer({});
    odd.setup.steps[0].status = 'LATER' as SetupStatus;
    expect(parseSetup(odd)).toBeNull();
  });
});

describe('the texts exist in French, Arabic and English', () => {
  const keys = (value: unknown, prefix = ''): string[] =>
    Object.entries(value as Record<string, unknown>).flatMap(([key, item]) =>
      typeof item === 'object' && item !== null
        ? keys(item, `${prefix}${key}.`)
        : [`${prefix}${key}`],
    );

  it('has the same keys in the three languages', () => {
    const french = keys(fr.providerSetup).sort();
    expect(keys(ar.providerSetup).sort()).toEqual(french);
    expect(keys(en.providerSetup).sort()).toEqual(french);
  });

  it('has a title and a lead for every step', () => {
    for (const key of ['trades', 'zone', 'availability', 'photoBio', 'services']) {
      const group = (fr.providerSetup as Record<string, { title?: string; lead?: string }>)[key];
      expect(group.title).toBeTruthy();
      expect(group.lead).toBeTruthy();
    }
  });
});
