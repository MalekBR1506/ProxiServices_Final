import { describe, expect, it } from 'vitest';

import {
  computeChecklist,
  computeTips,
  MAX_TIPS,
  type ProviderNumbers,
} from '@/lib/provider-tips/rules';

// A provider with nothing to improve: every test changes only what it checks.
const GOOD: ProviderNumbers = {
  status: 'APPROVED',
  bioLength: 120,
  hasLocation: true,
  categories: 2,
  services: 3,
  pricedServices: 3,
  ratingAvg: 4.6,
  ratingCount: 10,
  stalePending: 0,
  answered: 10,
  declined: 1,
  completed: 8,
};

const tipsFor = (change: Partial<ProviderNumbers>) => computeTips({ ...GOOD, ...change });

describe('computeTips: one rule each', () => {
  it('has nothing to say to a provider who does everything right', () => {
    expect(computeTips(GOOD)).toEqual([]);
  });

  it('ADD_CATEGORY: no trade', () => {
    expect(tipsFor({ categories: 0 })).toEqual(['ADD_CATEGORY']);
  });

  it('ADD_SERVICE: no service', () => {
    expect(tipsFor({ services: 0, pricedServices: 0 })).toEqual(['ADD_SERVICE']);
  });

  it('COMPLETE_BIO: a bio under 40 characters, and not at exactly 40', () => {
    expect(tipsFor({ bioLength: 39 })).toEqual(['COMPLETE_BIO']);
    expect(tipsFor({ bioLength: 40 })).toEqual([]);
  });

  it('ADD_PRICES: services but none with a price; not without service', () => {
    expect(tipsFor({ pricedServices: 0 })).toEqual(['ADD_PRICES']);
    expect(tipsFor({ services: 0, pricedServices: 0 })).not.toContain('ADD_PRICES');
  });

  it('SET_LOCATION: no position', () => {
    expect(tipsFor({ hasLocation: false })).toEqual(['SET_LOCATION']);
  });

  it('ANSWER_PENDING: a request waiting too long', () => {
    expect(tipsFor({ stalePending: 1 })).toEqual(['ANSWER_PENDING']);
  });

  it('ACCEPT_MORE: more than half declined, after 5 answers; not before, not at half', () => {
    expect(tipsFor({ answered: 10, declined: 6 })).toEqual(['ACCEPT_MORE']);
    expect(tipsFor({ answered: 10, declined: 5 })).toEqual([]);
    expect(tipsFor({ answered: 4, declined: 4 })).toEqual([]);
  });

  it('ASK_REVIEWS: 3 jobs done and fewer reviews than half of them', () => {
    expect(tipsFor({ completed: 6, ratingCount: 2 })).toEqual(['ASK_REVIEWS']);
    expect(tipsFor({ completed: 6, ratingCount: 3 })).toEqual([]);
    expect(tipsFor({ completed: 2, ratingCount: 0 })).toEqual([]);
  });

  it('IMPROVE_QUALITY: a low rating from at least 5 reviews', () => {
    expect(tipsFor({ ratingAvg: 3.4, ratingCount: 5, completed: 5 })).toEqual(['IMPROVE_QUALITY']);
    expect(tipsFor({ ratingAvg: 3.5, ratingCount: 5, completed: 5 })).toEqual([]);
    expect(tipsFor({ ratingAvg: 2, ratingCount: 4, completed: 4 })).toEqual([]);
  });
});

describe('computeTips: how many and in what order', () => {
  const EMPTY: ProviderNumbers = {
    status: 'PENDING',
    bioLength: 0,
    hasLocation: false,
    categories: 0,
    services: 0,
    pricedServices: 0,
    ratingAvg: 0,
    ratingCount: 0,
    stalePending: 0,
    answered: 0,
    declined: 0,
    completed: 0,
  };

  it('gives at most 3, the most important first', () => {
    expect(computeTips(EMPTY)).toEqual(['ADD_CATEGORY', 'ADD_SERVICE', 'COMPLETE_BIO']);
    expect(computeTips(EMPTY)).toHaveLength(MAX_TIPS);
  });

  it('moves on to the next ones when the first are done', () => {
    expect(computeTips({ ...EMPTY, categories: 1, services: 1, bioLength: 50 })).toEqual([
      'ADD_PRICES',
      'SET_LOCATION',
    ]);
  });

  it('gives each code once', () => {
    const tips = computeTips({ ...EMPTY, stalePending: 4 });

    expect(new Set(tips).size).toBe(tips.length);
  });
});

describe('computeChecklist', () => {
  it('is 100 % for a provider who has everything', () => {
    const checklist = computeChecklist(GOOD);

    expect(checklist.percent).toBe(100);
    expect(checklist.items.every((item) => item.done)).toBe(true);
  });

  it('is 0 % for an empty profile', () => {
    expect(
      computeChecklist({
        ...GOOD,
        status: 'PENDING',
        bioLength: 0,
        hasLocation: false,
        categories: 0,
        services: 0,
        pricedServices: 0,
      }).percent,
    ).toBe(0);
  });

  it('counts each step once: 6 steps, 1 step is 17 %, 3 steps are 50 %, 5 steps are 83 %', () => {
    const base = {
      status: 'PENDING' as const,
      bioLength: 0,
      hasLocation: false,
      categories: 0,
      services: 0,
      pricedServices: 0,
    };

    expect(computeChecklist({ ...GOOD, ...base, categories: 1 }).percent).toBe(17);
    expect(
      computeChecklist({ ...GOOD, ...base, categories: 1, bioLength: 50, hasLocation: true })
        .percent,
    ).toBe(50);
    expect(computeChecklist({ ...GOOD, status: 'PENDING' }).percent).toBe(83);
  });

  it('marks the steps one by one, with their codes', () => {
    const { items } = computeChecklist({ ...GOOD, status: 'PENDING', hasLocation: false });

    expect(items.filter((item) => !item.done).map((item) => item.code)).toEqual([
      'LOCATION',
      'APPROVED',
    ]);
  });

  it('does not count the account as approved while it waits or is suspended', () => {
    for (const status of ['PENDING', 'SUSPENDED'] as const) {
      expect(
        computeChecklist({ ...GOOD, status }).items.find((i) => i.code === 'APPROVED')?.done,
      ).toBe(false);
    }
  });
});
