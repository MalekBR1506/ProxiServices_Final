import { describe, expect, it } from 'vitest';

import { keywordFallback } from '../../../lib/chatbot/fallback';
import { CATEGORY_SLUGS } from '../../../lib/chatbot/types';
import { EVAL_CASES, type EvalGroup } from './cases';

// Runs the test set through the keyword fallback ONLY: no LLM, no key, no network. It prints a table
// per language (right, wrong, no answer) and fails under a minimum score. The cases of a trade that does
// not exist on this branch are left out (the 8 trades of the trade requests arrive with that PR).

const KNOWN = new Set<string>(CATEGORY_SLUGS);
const GROUPS: EvalGroup[] = ['fr', 'en', 'ar', 'derjaAr', 'derjaLatin', 'mixed', 'noTrade'];

// Minimum share of right answers, per way of writing. Raise them when the keywords improve.
const MINIMUM: Record<EvalGroup, number> = {
  fr: 0.95,
  en: 0.95,
  ar: 0.95,
  derjaAr: 0.9,
  derjaLatin: 0.9,
  mixed: 0.9,
  noTrade: 1,
};

type Row = { right: number; wrong: number; none: number; total: number };

const cases = EVAL_CASES.filter((c) => c.expected === null || KNOWN.has(c.expected));

function run() {
  const rows = new Map<EvalGroup, Row>();
  const failures: string[] = [];
  for (const group of GROUPS) rows.set(group, { right: 0, wrong: 0, none: 0, total: 0 });
  for (const c of cases) {
    const row = rows.get(c.group)!;
    const got = keywordFallback(c.text).category;
    row.total += 1;
    if (got === c.expected) row.right += 1;
    else {
      if (got === null) row.none += 1;
      else row.wrong += 1;
      failures.push(`[${c.group}] "${c.text}" expected ${String(c.expected)}, got ${String(got)}`);
    }
  }
  return { rows, failures };
}

describe('keyword fallback: multilingual category test set', () => {
  it('has at least 150 messages in the full set', () => {
    expect(EVAL_CASES.length).toBeGreaterThanOrEqual(150);
  });

  it('reaches the minimum score in every way of writing', () => {
    const { rows, failures } = run();
    const table = GROUPS.map((g) => {
      const r = rows.get(g)!;
      return `${g.padEnd(11)} right ${String(r.right).padStart(3)}  wrong ${String(r.wrong).padStart(3)}  no answer ${String(r.none).padStart(3)}  / ${r.total}`;
    });
    console.info(
      `\n${table.join('\n')}\n\nStill wrong (${failures.length}):\n${failures.join('\n')}`,
    );
    for (const g of GROUPS) {
      const r = rows.get(g)!;
      expect(r.right / r.total, `score of ${g}`).toBeGreaterThanOrEqual(MINIMUM[g]);
    }
  });
});
