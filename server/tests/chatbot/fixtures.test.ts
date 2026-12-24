import { describe, expect, it } from 'vitest';

import { detectScript } from '../../lib/chatbot/fallback';
import { CATEGORY_SLUGS, LANGUAGES } from '../../lib/chatbot/types';
import { FIXTURES, type FixtureGroup } from './fixtures';

// The list of messages is a test tool: if it is wrong, every test that uses it is wrong. This file checks
// the list itself, before the other tests use it.

const GROUPS: FixtureGroup[] = ['fr', 'ar', 'derjaAr', 'derjaLatin', 'en'];

describe('the multilingual fixtures: the list', () => {
  it('has about twenty messages', () => {
    expect(FIXTURES.length).toBeGreaterThanOrEqual(20);
  });

  it('has at least four messages in every language and script', () => {
    for (const group of GROUPS) {
      expect(FIXTURES.filter((fixture) => fixture.group === group).length).toBeGreaterThanOrEqual(
        4,
      );
    }
  });

  it('has no two fixtures with the same id or the same message', () => {
    expect(new Set(FIXTURES.map((fixture) => fixture.id)).size).toBe(FIXTURES.length);
    expect(new Set(FIXTURES.map((fixture) => fixture.message)).size).toBe(FIXTURES.length);
  });

  it('only expects a category of the seed, or null', () => {
    for (const fixture of FIXTURES) {
      if (fixture.category !== null) expect(CATEGORY_SLUGS).toContain(fixture.category);
    }
  });

  it('only expects a language of the API', () => {
    for (const fixture of FIXTURES) expect(LANGUAGES).toContain(fixture.language);
  });

  it('is urgent with no category for an emergency, and normal with a category for the rest', () => {
    for (const fixture of FIXTURES) {
      if (fixture.urgency === 'urgent') expect(fixture.category).toBeNull();
      else expect(fixture.category).not.toBeNull();
    }
  });

  it('has an emergency in every language and script', () => {
    for (const group of GROUPS) {
      expect(
        FIXTURES.some((fixture) => fixture.group === group && fixture.urgency === 'urgent'),
      ).toBe(true);
    }
  });

  it('covers at least five different trades', () => {
    const trades = new Set(
      FIXTURES.flatMap((fixture) => (fixture.category ? [fixture.category] : [])),
    );
    expect(trades.size).toBeGreaterThanOrEqual(5);
  });

  it('is written the way its group says (the script of the message)', () => {
    for (const fixture of FIXTURES) {
      expect(detectScript(fixture.message), fixture.id).toBe(fixture.group);
    }
  });

  it('keeps the answer language of a group: derja for both derja scripts', () => {
    for (const fixture of FIXTURES) {
      const expected =
        fixture.group === 'derjaAr' || fixture.group === 'derjaLatin' ? 'derja' : fixture.group;
      expect(fixture.language, fixture.id).toBe(expected);
    }
  });
});
