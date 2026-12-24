import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rateLimited } from '@/lib/rate-limit';
import {
  memoryRateLimit as rateLimit,
  resetMemoryRateLimits as resetRateLimits,
} from '@/lib/rate-limit-memory';

// The shared limiter needs Prisma only to count; this file tests the memory one and the 429 answer.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

const OPTIONS = { limit: 3, windowMs: 60_000 };

beforeEach(() => {
  resetRateLimits();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-12-06T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('rateLimit', () => {
  it('allows `limit` calls and refuses the next one', () => {
    for (let call = 1; call <= 3; call += 1) {
      expect(rateLimit('a', OPTIONS), `call ${call}`).toEqual({ allowed: true });
    }
    expect(rateLimit('a', OPTIONS)).toEqual({ allowed: false, retryAfter: 60 });
  });

  it('says how many seconds to wait: until the oldest call leaves the window, rounded up', () => {
    rateLimit('a', OPTIONS);
    vi.advanceTimersByTime(10_500);
    rateLimit('a', OPTIONS);
    rateLimit('a', OPTIONS);

    expect(rateLimit('a', OPTIONS)).toEqual({ allowed: false, retryAfter: 50 });
    vi.advanceTimersByTime(20_000);
    expect(rateLimit('a', OPTIONS)).toEqual({ allowed: false, retryAfter: 30 });
  });

  it('never says to wait less than one second', () => {
    for (let call = 0; call < 3; call += 1) rateLimit('a', OPTIONS);
    vi.advanceTimersByTime(59_999);

    expect(rateLimit('a', OPTIONS)).toEqual({ allowed: false, retryAfter: 1 });
  });

  it('allows again when the window has passed', () => {
    for (let call = 0; call < 3; call += 1) rateLimit('a', OPTIONS);
    expect(rateLimit('a', OPTIONS).allowed).toBe(false);

    vi.advanceTimersByTime(60_000);

    for (let call = 1; call <= 3; call += 1) {
      expect(rateLimit('a', OPTIONS), `call ${call}`).toEqual({ allowed: true });
    }
    expect(rateLimit('a', OPTIONS).allowed).toBe(false);
  });

  it('slides: a place is freed when the oldest call leaves, not all at once', () => {
    rateLimit('a', OPTIONS);
    vi.advanceTimersByTime(30_000);
    rateLimit('a', OPTIONS);
    rateLimit('a', OPTIONS);
    expect(rateLimit('a', OPTIONS).allowed).toBe(false);

    vi.advanceTimersByTime(30_000);

    expect(rateLimit('a', OPTIONS).allowed).toBe(true);
    expect(rateLimit('a', OPTIONS).allowed).toBe(false);
  });

  it('does not count a refused call', () => {
    for (let call = 0; call < 3; call += 1) rateLimit('a', OPTIONS);
    for (let call = 0; call < 10; call += 1) rateLimit('a', OPTIONS);

    vi.advanceTimersByTime(60_000);

    expect(rateLimit('a', OPTIONS)).toEqual({ allowed: true });
  });

  it('keeps a separate counter for each key', () => {
    for (let call = 0; call < 3; call += 1) rateLimit('a', OPTIONS);

    expect(rateLimit('a', OPTIONS).allowed).toBe(false);
    expect(rateLimit('b', OPTIONS)).toEqual({ allowed: true });
  });

  it('uses the options of each call', () => {
    expect(rateLimit('x', { limit: 1, windowMs: 1000 }).allowed).toBe(true);
    expect(rateLimit('x', { limit: 1, windowMs: 1000 })).toEqual({ allowed: false, retryAfter: 1 });
    expect(rateLimit('y', { limit: 1, windowMs: 5000 }).allowed).toBe(true);
    expect(rateLimit('y', { limit: 1, windowMs: 5000 })).toEqual({ allowed: false, retryAfter: 5 });
  });

  it('forgets everything with resetRateLimits', () => {
    for (let call = 0; call < 3; call += 1) rateLimit('a', OPTIONS);
    resetRateLimits();

    expect(rateLimit('a', OPTIONS)).toEqual({ allowed: true });
  });
});

describe('rateLimited', () => {
  it('is a 429 RATE_LIMITED with Retry-After in seconds, never cached', async () => {
    const response = rateLimited(42);

    expect(response.status).toBe(429);
    expect(response.headers.get('retry-after')).toBe('42');
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(await response.json()).toEqual({
      error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' },
    });
  });
});
