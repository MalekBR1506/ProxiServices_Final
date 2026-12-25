import { describe, expect, it } from 'vitest';

import {
  PLACE_QUERY_MAX,
  PLACE_QUERY_MIN,
  placeAtSchema,
  placeSearchSchema,
} from '../../lib/validation/geo';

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

describe('placeAtSchema', () => {
  it('reads the degrees of the query string as numbers', () => {
    const parsed = placeAtSchema.safeParse({ lat: '36.7468', lng: ' 10.3046 ', language: 'ar' });
    expect(parsed.success).toBe(true);
    expect(parsed.data).toEqual({ lat: 36.7468, lng: 10.3046, language: 'ar' });
    expect(placeAtSchema.safeParse({ lat: '-3', lng: '-170' }).success).toBe(true);
  });

  it('refuses a missing point', () => {
    expect(placeAtSchema.safeParse({}).success).toBe(false);
    expect(placeAtSchema.safeParse({ lat: '36.8' }).success).toBe(false);
    expect(placeAtSchema.safeParse({ lng: '10.1' }).success).toBe(false);
  });

  it('refuses what is not a number', () => {
    for (const lat of ['abc', '', '36,8', '1e3', 'NaN', 'Infinity', '36.8.1']) {
      expect(placeAtSchema.safeParse({ lat, lng: '10' }).success).toBe(false);
    }
  });

  it('refuses a point outside the globe', () => {
    expect(placeAtSchema.safeParse({ lat: '90.1', lng: '10' }).success).toBe(false);
    expect(placeAtSchema.safeParse({ lat: '-91', lng: '10' }).success).toBe(false);
    expect(placeAtSchema.safeParse({ lat: '36', lng: '180.5' }).success).toBe(false);
    expect(placeAtSchema.safeParse({ lat: '36', lng: '-181' }).success).toBe(false);
  });

  it('refuses another language', () => {
    expect(placeAtSchema.safeParse({ lat: '36', lng: '10', language: 'de' }).success).toBe(false);
  });
});
