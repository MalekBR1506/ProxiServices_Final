import { describe, expect, it } from 'vitest';

import { createTtlCache, pointKey, searchKey } from '@/lib/geo/place-cache';
import { rateLimit, resetRateLimits } from '@/lib/geo/rate-limit';

describe('the place cache', () => {
  it('gives back what was stored until it expires', () => {
    let now = 1000;
    const cache = createTtlCache<string>({ ttlMs: 100, maxEntries: 10, now: () => now });

    cache.set('a', 'one');
    expect(cache.get('a')).toBe('one');
    now += 99;
    expect(cache.get('a')).toBe('one');
    now += 1;
    expect(cache.get('a')).toBeUndefined();
  });

  it('forgets the oldest entry when it is full', () => {
    const cache = createTtlCache<number>({ ttlMs: 1000, maxEntries: 2, now: () => 0 });

    cache.set('a', 1);
    cache.set('b', 2);
    cache.set('c', 3);

    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    expect(cache.get('c')).toBe(3);
  });

  it('does not grow when the same key is stored again, and starts its time again', () => {
    let now = 0;
    const cache = createTtlCache<number>({ ttlMs: 100, maxEntries: 2, now: () => now });

    cache.set('a', 1);
    cache.set('b', 2);
    now = 90;
    cache.set('a', 10);
    now = 150;

    expect(cache.get('a')).toBe(10);
    expect(cache.get('b')).toBeUndefined();
  });

  it('treats capitals, spaces and the language as part of the key', () => {
    expect(searchKey('  La   MARSA ', 'fr')).toBe(searchKey('la marsa', 'fr'));
    expect(searchKey('la marsa', 'fr')).not.toBe(searchKey('la marsa', 'en'));
  });
});

describe('the place search limit', () => {
  it('lets `limit` requests through in a window, then says when to come back', () => {
    resetRateLimits();
    const options = { limit: 3, windowMs: 60_000 };

    expect(rateLimit('u1', { ...options, now: 0 })).toEqual({ ok: true });
    expect(rateLimit('u1', { ...options, now: 1000 })).toEqual({ ok: true });
    expect(rateLimit('u1', { ...options, now: 2000 })).toEqual({ ok: true });
    expect(rateLimit('u1', { ...options, now: 10_000 })).toEqual({
      ok: false,
      retryAfterSeconds: 50,
    });
  });

  it('starts again when the window is over, and counts each key on its own', () => {
    resetRateLimits();
    const options = { limit: 1, windowMs: 1000 };

    expect(rateLimit('u1', { ...options, now: 0 }).ok).toBe(true);
    expect(rateLimit('u1', { ...options, now: 500 }).ok).toBe(false);
    expect(rateLimit('u2', { ...options, now: 500 }).ok).toBe(true);
    expect(rateLimit('u1', { ...options, now: 1000 }).ok).toBe(true);
  });

  it('never says to wait less than one second', () => {
    resetRateLimits();
    const options = { limit: 1, windowMs: 1000 };

    rateLimit('u1', { ...options, now: 0 });

    expect(rateLimit('u1', { ...options, now: 999.9 })).toEqual({
      ok: false,
      retryAfterSeconds: 1,
    });
  });
});

describe('the key of a point', () => {
  it('is the same for a pin moved a few metres, and differs by language', () => {
    expect(pointKey(36.7468, 10.3046, 'fr')).toBe(pointKey(36.74684, 10.30462, 'fr'));
    expect(pointKey(36.7468, 10.3046, 'fr')).not.toBe(pointKey(36.7468, 10.3046, 'en'));
  });

  it('differs for a point about a kilometre away', () => {
    expect(pointKey(36.7468, 10.3046, 'fr')).not.toBe(pointKey(36.7568, 10.3046, 'fr'));
  });

  it('keeps a "nothing here" answer (null) until it expires', () => {
    let now = 0;
    const cache = createTtlCache<string | null>({ ttlMs: 100, maxEntries: 5, now: () => now });
    cache.set('sea', null);
    expect(cache.get('sea')).toBeNull();
    expect(cache.get('other')).toBeUndefined();
    now = 101;
    expect(cache.get('sea')).toBeUndefined();
  });
});
