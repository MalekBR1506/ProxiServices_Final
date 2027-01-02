import ar from '@/i18n/ar.json';
import en from '@/i18n/en.json';
import fr from '@/i18n/fr.json';
import {
  CHECKLIST_CODES,
  TIP_CODES,
  checklistKey,
  clampPercent,
  doneCount,
  knownTips,
  showChecklist,
  tipKey,
} from '@/lib/provider-tips';

const dictionaries = { fr, en, ar } as const;
const lookup = (dictionary: unknown, key: string): unknown =>
  key
    .split('.')
    .reduce((value, part) => (value as Record<string, unknown> | undefined)?.[part], dictionary);

describe('the texts of the tips and the checklist', () => {
  it.each(Object.entries(dictionaries))(
    '%s has a text for every tip and step',
    (_language, dictionary) => {
      for (const code of TIP_CODES) {
        expect(typeof lookup(dictionary, tipKey(code))).toBe('string');
      }
      for (const code of CHECKLIST_CODES) {
        expect(typeof lookup(dictionary, checklistKey(code))).toBe('string');
      }
      for (const key of ['welcomeTitle', 'welcomeLead', 'progress', 'done', 'todo', 'tipsTitle']) {
        expect(typeof lookup(dictionary, `providerTips.${key}`)).toBe('string');
      }
    },
  );

  it('keeps the placeholders of the progress text in every language', () => {
    for (const dictionary of Object.values(dictionaries)) {
      const text = lookup(dictionary, 'providerTips.progress') as string;
      for (const name of ['{{done}}', '{{total}}', '{{percent}}']) expect(text).toContain(name);
    }
  });
});

describe('knownTips', () => {
  it('keeps the codes the app can write and drops the others', () => {
    expect(knownTips(['COMPLETE_BIO', 'NEW_CODE_OF_A_NEWER_SERVER', 42, 'ADD_PRICES'])).toEqual([
      'COMPLETE_BIO',
      'ADD_PRICES',
    ]);
  });
});

describe('the checklist', () => {
  const items = (done: boolean[]) =>
    done.map((value, index) => ({ code: CHECKLIST_CODES[index], done: value }));

  it('clamps the percentage between 0 and 100', () => {
    expect(clampPercent(66.6)).toBe(67);
    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(250)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);
  });

  it('is shown while a step is missing and hidden when all are done', () => {
    expect(
      showChecklist({ percent: 67, items: items([true, true, true, true, false, false]) }),
    ).toBe(true);
    expect(
      showChecklist({ percent: 100, items: items([true, true, true, true, true, true]) }),
    ).toBe(false);
  });

  it('counts the done steps', () => {
    expect(doneCount(items([true, false, true, false, false, false]))).toBe(2);
  });
});
