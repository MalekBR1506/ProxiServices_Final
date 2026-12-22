// The tips and the welcome checklist of a provider (M23): the types of GET /api/provider/tips and the
// keys of their texts. The server only sends codes; the sentences are in the i18n files (providerTips.*),
// so they follow the language of the user. Pure functions, tested in __tests__/provider-tips.test.ts.

export const TIP_CODES = [
  'ADD_CATEGORY',
  'ADD_SERVICE',
  'COMPLETE_BIO',
  'ADD_PRICES',
  'SET_LOCATION',
  'ANSWER_PENDING',
  'ACCEPT_MORE',
  'ASK_REVIEWS',
  'IMPROVE_QUALITY',
] as const;
export type TipCode = (typeof TIP_CODES)[number];

export const CHECKLIST_CODES = [
  'BIO',
  'CATEGORY',
  'SERVICE',
  'PRICE',
  'LOCATION',
  'APPROVED',
] as const;
export type ChecklistCode = (typeof CHECKLIST_CODES)[number];

export type ChecklistItem = { code: ChecklistCode; done: boolean };
export type ProviderTips = {
  tips: TipCode[];
  checklist: { percent: number; items: ChecklistItem[] };
};

export const PROVIDER_TIPS_PATH = '/api/provider/tips';

export function isTipCode(value: unknown): value is TipCode {
  return typeof value === 'string' && (TIP_CODES as readonly string[]).includes(value);
}

// The tips the app can write: a code that a newer server adds is ignored instead of showing a raw code.
export function knownTips(tips: readonly unknown[]): TipCode[] {
  return tips.filter(isTipCode);
}

export function tipKey(code: TipCode): string {
  return `providerTips.tips.${code}`;
}

export function checklistKey(code: ChecklistCode): string {
  return `providerTips.checklist.${code}`;
}

// 0 to 100, whole, whatever the server sent.
export function clampPercent(percent: number): number {
  if (!Number.isFinite(percent)) return 0;
  return Math.min(100, Math.max(0, Math.round(percent)));
}

// The checklist is shown while a step is missing; once everything is done it disappears.
export function showChecklist(checklist: ProviderTips['checklist']): boolean {
  return clampPercent(checklist.percent) < 100 && checklist.items.some((item) => !item.done);
}

export function doneCount(items: readonly ChecklistItem[]): number {
  return items.filter((item) => item.done).length;
}
