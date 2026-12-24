// The set-up wizard of a new provider (M23): the types of GET and PATCH /api/provider/setup and the
// rules of the wizard (which step opens, what can be skipped, when it is finished). Pure functions, no
// React: tested in __tests__/provider-setup.test.ts. The server owns the saved progress
// (server/lib/provider-setup); the texts are in the i18n files (providerSetup.*).

export const SETUP_STEPS = [
  'TRADES',
  'ZONE',
  'AVAILABILITY',
  'PHOTO_BIO',
  'SERVICES_PRICES',
] as const;
export type SetupStep = (typeof SETUP_STEPS)[number];
export type SetupStatus = 'PENDING' | 'DONE' | 'SKIPPED';

export const SETUP_PATH = '/api/provider/setup';

export type SetupView = Readonly<{
  steps: readonly { step: SetupStep; required: boolean; status: SetupStatus }[];
  currentStep: SetupStep;
  requiredDone: number;
  requiredTotal: number;
  setupComplete: boolean;
}>;

// The keys of the PATCH body, one per step.
const BODY_KEY: Record<SetupStep, string> = {
  TRADES: 'trades',
  ZONE: 'zone',
  AVAILABILITY: 'availability',
  PHOTO_BIO: 'photoBio',
  SERVICES_PRICES: 'servicesPrices',
};

export function isSetupStep(value: unknown): value is SetupStep {
  return typeof value === 'string' && (SETUP_STEPS as readonly string[]).includes(value);
}

function isStatus(value: unknown): value is SetupStatus {
  return value === 'PENDING' || value === 'DONE' || value === 'SKIPPED';
}

// The three first steps must be done; the two last can be skipped ("Passer").
export function isRequired(step: SetupStep): boolean {
  return step === 'TRADES' || step === 'ZONE' || step === 'AVAILABILITY';
}

export function canSkip(step: SetupStep): boolean {
  return !isRequired(step);
}

export function stepNumber(step: SetupStep): number {
  return SETUP_STEPS.indexOf(step) + 1;
}

export function nextStep(step: SetupStep): SetupStep | null {
  return SETUP_STEPS[SETUP_STEPS.indexOf(step) + 1] ?? null;
}

export function previousStep(step: SetupStep): SetupStep | null {
  const index = SETUP_STEPS.indexOf(step);
  return index > 0 ? SETUP_STEPS[index - 1] : null;
}

export function isLastStep(step: SetupStep): boolean {
  return nextStep(step) === null;
}

// The progress bar: how far the provider is, from 0 to 100 (step 1 of 5 = 20).
export function progressPercent(step: SetupStep): number {
  return Math.round((stepNumber(step) / SETUP_STEPS.length) * 100);
}

// Checks the answer of the server; null when it does not look like a set-up (the wizard then stays
// closed instead of blocking the provider).
export function parseSetup(raw: unknown): SetupView | null {
  const setup = (raw as { setup?: unknown } | null | undefined)?.setup as
    Record<string, unknown> | undefined;
  if (typeof setup !== 'object' || setup === null) return null;
  if (!Array.isArray(setup.steps) || !isSetupStep(setup.currentStep)) return null;
  const steps: { step: SetupStep; required: boolean; status: SetupStatus }[] = [];
  for (const item of setup.steps as unknown[]) {
    const entry = item as { step?: unknown; required?: unknown; status?: unknown } | null;
    if (!entry || !isSetupStep(entry.step) || !isStatus(entry.status)) return null;
    steps.push({ step: entry.step, required: isRequired(entry.step), status: entry.status });
  }
  if (steps.length !== SETUP_STEPS.length) return null;
  const requiredDone = steps.filter((s) => s.required && s.status === 'DONE').length;
  const requiredTotal = steps.filter((s) => s.required).length;
  return {
    steps,
    currentStep: setup.currentStep,
    requiredDone,
    requiredTotal,
    setupComplete: requiredDone === requiredTotal,
  };
}

// Is the wizard to show? Yes while a required step is missing. Without an answer (loading, error) it
// stays closed: a network problem never locks a provider out of the app.
export function needsWizard(view: SetupView | null): boolean {
  return view !== null && !view.setupComplete;
}

export function statusOf(view: SetupView, step: SetupStep): SetupStatus {
  return view.steps.find((item) => item.step === step)?.status ?? 'PENDING';
}

// The step the wizard opens at: the one saved by the server (the provider left there). If the answer is
// odd, the first required step that is not done.
export function openingStep(view: SetupView): SetupStep {
  if (isSetupStep(view.currentStep)) return view.currentStep;
  const first = view.steps.find((item) => item.required && item.status !== 'DONE');
  return first?.step ?? SETUP_STEPS[0];
}

// What the wizard knows of the provider to decide if "Continuer" is allowed.
export type SetupFacts = Readonly<{
  categoryCount: number;
  delegation: string | null;
  intervalCount: number;
  bioTooLong: boolean;
}>;

// The three required steps need their data; the two optional steps never block.
export function canContinue(step: SetupStep, facts: SetupFacts): boolean {
  switch (step) {
    case 'TRADES':
      return facts.categoryCount > 0;
    case 'ZONE':
      return facts.delegation !== null && facts.delegation !== '';
    case 'AVAILABILITY':
      return facts.intervalCount > 0;
    case 'PHOTO_BIO':
      return !facts.bioTooLong;
    case 'SERVICES_PRICES':
      return true;
  }
}

// The body of the PATCH after "Continuer" (DONE) or "Passer" (SKIPPED): the status of the step, and the
// step to reopen at next time (the following one, or the same one at the end).
export function progressBody(step: SetupStep, status: Exclude<SetupStatus, 'PENDING'>) {
  return {
    steps: { [BODY_KEY[step]]: status },
    currentStep: nextStep(step) ?? step,
  };
}

// After "Retour": only the step to reopen at changes.
export function stepOnlyBody(step: SetupStep) {
  return { currentStep: step };
}

// The first required step that is not done yet, or null when the three are done. After the last step
// the wizard goes back there if the server still says the set-up is not complete.
export function firstMissingRequired(view: SetupView): SetupStep | null {
  const missing = view.steps.find((item) => item.required && item.status !== 'DONE');
  return missing?.step ?? null;
}

// The text key of a step in the i18n files: providerSetup.<key>.title, .lead...
export const STEP_TEXT_KEY: Record<SetupStep, string> = {
  TRADES: 'trades',
  ZONE: 'zone',
  AVAILABILITY: 'availability',
  PHOTO_BIO: 'photoBio',
  SERVICES_PRICES: 'services',
};

// The profile checklist: one line per step, "done" (filled), "skipped" (the provider chose "Passer") or
// "missing". A bio already written counts for the photo and bio step even if it was skipped, because
// the information is there.
export type ChecklistState = 'done' | 'skipped' | 'missing';
export type ChecklistItem = Readonly<{ step: SetupStep; required: boolean; state: ChecklistState }>;

export function checklistItems(view: SetupView, facts: { bio?: string } = {}): ChecklistItem[] {
  return view.steps.map(({ step, required, status }) => {
    let state: ChecklistState = 'missing';
    if (status === 'DONE') state = 'done';
    else if (status === 'SKIPPED') state = 'skipped';
    if (step === 'PHOTO_BIO' && state !== 'done' && (facts.bio ?? '').trim() !== '') state = 'done';
    return { step, required, state };
  });
}

export type ChecklistSummary = Readonly<{
  filled: number;
  total: number;
  percent: number;
  // Required steps still missing: they hide the provider from the searches until they are done.
  requiredMissing: number;
}>;

export function checklistSummary(items: readonly ChecklistItem[]): ChecklistSummary {
  const filled = items.filter((item) => item.state === 'done').length;
  const total = items.length;
  return {
    filled,
    total,
    percent: total === 0 ? 0 : Math.round((filled / total) * 100),
    requiredMissing: items.filter((item) => item.required && item.state !== 'done').length,
  };
}

// The ?step= of the route: a step to edit on its own. Anything else (missing, unknown, a list) is null.
export function stepFromParam(raw: string | string[] | undefined): SetupStep | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return isSetupStep(value) ? value : null;
}

// The little text under a step that has nothing yet (an empty state), or null. Keys are under
// providerSetup.*. The trades step has its own empty state (no trade to choose from), so it is not here.
export type HintFacts = Readonly<{
  delegation: string | null;
  availabilityReady: boolean;
  intervalCount: number;
  bio: string;
  servicesReady: boolean;
  serviceCount: number;
}>;

export function emptyHintKey(step: SetupStep, facts: HintFacts): string | null {
  switch (step) {
    case 'TRADES':
      return null;
    case 'ZONE':
      return facts.delegation === null || facts.delegation === '' ? 'zone.empty' : null;
    case 'AVAILABILITY':
      return facts.availabilityReady && facts.intervalCount === 0 ? 'availability.needOne' : null;
    case 'PHOTO_BIO':
      return facts.bio.trim() === '' ? 'photoBio.emptyBio' : null;
    case 'SERVICES_PRICES':
      return facts.servicesReady && facts.serviceCount === 0 ? 'services.emptyLater' : null;
  }
}
