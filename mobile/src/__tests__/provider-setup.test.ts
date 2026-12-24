import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  SETUP_STEPS,
  STEP_TEXT_KEY,
  canContinue,
  canSkip,
  checklistItems,
  checklistSummary,
  emptyHintKey,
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
  stepFromParam,
  stepOnlyBody,
  type HintFacts,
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

describe('the profile checklist', () => {
  it('has one line per step, in order, with the required flag', () => {
    const items = checklistItems(view({}));
    expect(items.map((item) => item.step)).toEqual([...SETUP_STEPS]);
    expect(items.map((item) => item.required)).toEqual([true, true, true, false, false]);
  });

  it('shows done, skipped and missing from the saved status', () => {
    const items = checklistItems(view({ TRADES: 'DONE', ZONE: 'DONE', PHOTO_BIO: 'SKIPPED' }));
    expect(items.map((item) => item.state)).toEqual([
      'done',
      'done',
      'missing',
      'skipped',
      'missing',
    ]);
  });

  it('counts a written bio for the photo and bio step, even if it was skipped', () => {
    const skipped = view({ PHOTO_BIO: 'SKIPPED' });
    expect(checklistItems(skipped)[3].state).toBe('skipped');
    expect(checklistItems(skipped, { bio: '   ' })[3].state).toBe('skipped');
    expect(checklistItems(skipped, { bio: 'Plombier depuis 10 ans' })[3].state).toBe('done');
    expect(checklistItems(view({}), { bio: 'Plombier' })[3].state).toBe('done');
  });

  it('does not change a required step because of the bio', () => {
    expect(checklistItems(view({}), { bio: 'Plombier' })[0].state).toBe('missing');
  });

  it('summarises what is filled and what is missing', () => {
    const summary = checklistSummary(
      checklistItems(view({ TRADES: 'DONE', ZONE: 'DONE', AVAILABILITY: 'DONE' })),
    );
    expect(summary).toEqual({ filled: 3, total: 5, percent: 60, requiredMissing: 0 });
    const early = checklistSummary(checklistItems(view({ TRADES: 'DONE' })));
    expect(early).toEqual({ filled: 1, total: 5, percent: 20, requiredMissing: 2 });
  });

  it('does not divide by zero on an empty list', () => {
    expect(checklistSummary([])).toEqual({ filled: 0, total: 0, percent: 0, requiredMissing: 0 });
  });

  it('reads the step of the route and ignores anything else', () => {
    expect(stepFromParam('PHOTO_BIO')).toBe('PHOTO_BIO');
    expect(stepFromParam(['ZONE', 'TRADES'])).toBe('ZONE');
    expect(stepFromParam('photo')).toBeNull();
    expect(stepFromParam('')).toBeNull();
    expect(stepFromParam(undefined)).toBeNull();
    expect(stepFromParam([])).toBeNull();
  });

  it('has a text key for every step, and the texts exist', () => {
    for (const step of SETUP_STEPS) {
      const group = (fr.providerSetup as Record<string, unknown>)[STEP_TEXT_KEY[step]];
      expect(group).toBeTruthy();
    }
    for (const dictionary of [fr, ar, en]) {
      const checklist = dictionary.providerSetup.checklist;
      for (const key of [
        'title',
        'count',
        'requiredMissing',
        'done',
        'skipped',
        'missing',
        'required',
        'open',
      ]) {
        expect((checklist as Record<string, string>)[key]).toBeTruthy();
      }
    }
  });
});

describe('the empty states of the steps', () => {
  const empty: HintFacts = {
    delegation: null,
    availabilityReady: true,
    intervalCount: 0,
    bio: '',
    servicesReady: true,
    serviceCount: 0,
  };

  it('says what is missing on a step with nothing yet', () => {
    expect(emptyHintKey('ZONE', empty)).toBe('zone.empty');
    expect(emptyHintKey('AVAILABILITY', empty)).toBe('availability.needOne');
    expect(emptyHintKey('PHOTO_BIO', empty)).toBe('photoBio.emptyBio');
    expect(emptyHintKey('SERVICES_PRICES', empty)).toBe('services.emptyLater');
  });

  it('has no hint for the trades step (it has its own empty state)', () => {
    expect(emptyHintKey('TRADES', empty)).toBeNull();
  });

  it('says nothing once the step has data', () => {
    const filled: HintFacts = {
      delegation: 'La Marsa',
      availabilityReady: true,
      intervalCount: 2,
      bio: 'Plombier',
      servicesReady: true,
      serviceCount: 1,
    };
    for (const step of SETUP_STEPS) expect(emptyHintKey(step, filled)).toBeNull();
  });

  it('treats an empty delegation text like no zone', () => {
    expect(emptyHintKey('ZONE', { ...empty, delegation: '' })).toBe('zone.empty');
  });

  it('waits for the hours and the services to load before saying they are empty', () => {
    expect(emptyHintKey('AVAILABILITY', { ...empty, availabilityReady: false })).toBeNull();
    expect(emptyHintKey('SERVICES_PRICES', { ...empty, servicesReady: false })).toBeNull();
  });

  it('has a text for every hint and for the empty trades list in the three languages', () => {
    for (const dictionary of [fr, ar, en]) {
      const texts = dictionary.providerSetup as Record<string, Record<string, string> | string>;
      for (const key of [
        'zone.empty',
        'availability.needOne',
        'photoBio.emptyBio',
        'services.emptyLater',
      ]) {
        const [group, name] = key.split('.');
        expect((texts[group] as Record<string, string>)[name]).toBeTruthy();
      }
      expect((texts.trades as Record<string, string>).emptyTitle).toBeTruthy();
      expect((texts.trades as Record<string, string>).emptyMessage).toBeTruthy();
      expect(texts.retry).toBeTruthy();
    }
  });
});

describe('editing one step from the checklist', () => {
  it('opens the wizard even when the set-up is complete, but only for a known step', () => {
    const complete = view({ TRADES: 'DONE', ZONE: 'DONE', AVAILABILITY: 'DONE' });
    expect(needsWizard(complete)).toBe(false);
    expect(stepFromParam('SERVICES_PRICES')).toBe('SERVICES_PRICES');
    expect(stepFromParam('NOPE')).toBeNull();
  });

  it('saves a step on its own without moving the saved step forward past it', () => {
    expect(progressBody('PHOTO_BIO', 'DONE')).toEqual({
      steps: { photoBio: 'DONE' },
      currentStep: 'SERVICES_PRICES',
    });
  });

  it('has the save, cancel and saved texts in the three languages', () => {
    for (const dictionary of [fr, ar, en]) {
      expect(dictionary.providerSetup.save).toBeTruthy();
      expect(dictionary.providerSetup.cancel).toBeTruthy();
      expect(dictionary.providerSetup.saved).toBeTruthy();
    }
  });
});
