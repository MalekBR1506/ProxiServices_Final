import { describe, expect, it } from 'vitest';

import { findCategory } from '../../../lib/chatbot/categories';
import { CATEGORY_SLUGS } from '../../../lib/chatbot/types';
import { NEW_TRADE_CASES, type NewTradeGroup } from './new-trades-cases';

// Runs the messages of the 8 new trades through the keyword search (findCategory) ONLY: no LLM, no key, no network.
// It prints a table per way of writing (right, wrong, no answer) and fails under a minimum score.

const GROUPS: NewTradeGroup[] = ['fr', 'en', 'ar', 'derjaAr', 'derjaLatin', 'mixed', 'noTrade'];
const NEW_TRADES = [
  'gardening',
  'masonry',
  'tiling',
  'heating',
  'ironwork',
  'aluminium-joinery',
  'moving',
  'satellite-tv',
] as const;

const MINIMUM: Record<NewTradeGroup, number> = {
  fr: 0.95,
  en: 0.95,
  ar: 0.95,
  derjaAr: 0.9,
  derjaLatin: 0.9,
  mixed: 0.9,
  noTrade: 1,
};

type Row = { right: number; wrong: number; none: number; total: number };

function run() {
  const rows = new Map<NewTradeGroup, Row>();
  const failures: string[] = [];
  for (const group of GROUPS) rows.set(group, { right: 0, wrong: 0, none: 0, total: 0 });
  for (const c of NEW_TRADE_CASES) {
    const row = rows.get(c.group)!;
    const got = findCategory(c.text);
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

describe('keyword fallback: the 8 new trades', () => {
  it('only uses trades that exist on this branch', () => {
    const known = new Set<string>(CATEGORY_SLUGS);
    for (const slug of NEW_TRADES) expect(known.has(slug), slug).toBe(true);
    for (const c of NEW_TRADE_CASES) {
      expect(c.expected === null || known.has(c.expected), c.text).toBe(true);
    }
  });

  it('has at least 4 messages for each new trade', () => {
    for (const slug of NEW_TRADES) {
      const count = NEW_TRADE_CASES.filter((c) => c.expected === slug).length;
      expect(count, slug).toBeGreaterThanOrEqual(4);
    }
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
