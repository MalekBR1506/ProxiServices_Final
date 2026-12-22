import { describe, expect, it } from 'vitest';

import { PLACE_QUERY_MAX, PLACE_QUERY_MIN, placeSearchSchema } from '../../lib/validation/geo';

describe('placeSearchSchema', () => {
  it('accepts a place name and trims it', () => {
    const parsed = placeSearchSchema.safeParse({ q: '  Ezzahra  ' });
    expect(parsed.success).toBe(true);
    expect(parsed.data?.q).toBe('Ezzahra');
  });

  it('counts the length after the trim: 2 to 100 characters', () => {
    expect(placeSearchSchema.safeParse({ q: ' a ' }).success).toBe(false);
    expect(placeSearchSchema.safeParse({ q: 'La' }).success).toBe(true);
    expect(placeSearchSchema.safeParse({ q: 'x'.repeat(PLACE_QUERY_MAX) }).success).toBe(true);
    expect(placeSearchSchema.safeParse({ q: 'x'.repeat(PLACE_QUERY_MAX + 1) }).success).toBe(false);
    expect(PLACE_QUERY_MIN).toBe(2);
    expect(PLACE_QUERY_MAX).toBe(100);
  });

  it('refuses a missing or non-text q', () => {
    expect(placeSearchSchema.safeParse({}).success).toBe(false);
    expect(placeSearchSchema.safeParse({ q: 42 }).success).toBe(false);
    expect(placeSearchSchema.safeParse({ q: null }).success).toBe(false);
  });

  it('accepts Arabic words', () => {
    expect(placeSearchSchema.safeParse({ q: 'المرسى' }).success).toBe(true);
  });

  it('takes the language fr, en or ar, or none', () => {
    for (const language of ['fr', 'en', 'ar']) {
      expect(placeSearchSchema.safeParse({ q: 'Tunis', language }).success).toBe(true);
    }
    expect(placeSearchSchema.safeParse({ q: 'Tunis' }).success).toBe(true);
  });

  it('refuses any other language', () => {
    expect(placeSearchSchema.safeParse({ q: 'Tunis', language: 'de' }).success).toBe(false);
    expect(placeSearchSchema.safeParse({ q: 'Tunis', language: '' }).success).toBe(false);
    expect(placeSearchSchema.safeParse({ q: 'Tunis', language: 'FR' }).success).toBe(false);
  });
});
