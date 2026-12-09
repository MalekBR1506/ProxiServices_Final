import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { clientIp, createRateLimiter } from '../lib/rate-limit';

const WINDOW = 15 * 60 * 1000;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:00:00.000Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createRateLimiter', () => {
  it('allows the first 5 uses of a key and refuses the 6th', () => {
    const limiter = createRateLimiter({ limit: 5, windowMs: WINDOW });

    for (let i = 0; i < 5; i++) expect(limiter.check('a@b.tn')).toEqual({ allowed: true });
    const sixth = limiter.check('a@b.tn');

    expect(sixth.allowed).toBe(false);
  });

  it('keeps the keys apart: one key being refused does not touch another', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: WINDOW });

    limiter.check('a@b.tn');

    expect(limiter.check('a@b.tn').allowed).toBe(false);
    expect(limiter.check('c@d.tn').allowed).toBe(true);
  });

  it('says in how many seconds to try again, rounded up, counted from the oldest use', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: WINDOW });
    limiter.check('k');
    vi.advanceTimersByTime(60_000);
    limiter.check('k');
    vi.advanceTimersByTime(30_500);

    const refused = limiter.check('k');

    // The oldest use leaves the window at 15 minutes: 15 min - 90.5 s = 809.5 s, rounded up.
    expect(refused).toEqual({ allowed: false, retryAfterSeconds: 810 });
  });

  it('allows the key again once the oldest use is out of the window', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: WINDOW });
    limiter.check('k');
    limiter.check('k');
    expect(limiter.check('k').allowed).toBe(false);

    vi.advanceTimersByTime(WINDOW - 1);
    expect(limiter.check('k').allowed).toBe(false);
    vi.advanceTimersByTime(1);

    expect(limiter.check('k').allowed).toBe(true);
  });

  it('is a sliding window, not a fixed one: uses count from their own moment', () => {
    const limiter = createRateLimiter({ limit: 2, windowMs: WINDOW });
    limiter.check('k'); // t = 0
    vi.advanceTimersByTime(10 * 60 * 1000);
    limiter.check('k'); // t = 10 min
    vi.advanceTimersByTime(6 * 60 * 1000); // t = 16 min: the first use is out, the second is not

    expect(limiter.check('k').allowed).toBe(true);
    expect(limiter.check('k').allowed).toBe(false);
  });

  it('does not count a refused call, so waiting is enough (hammering does not extend the wait)', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: WINDOW });
    limiter.check('k');
    for (let i = 0; i < 50; i++) limiter.check('k');

    vi.advanceTimersByTime(WINDOW);

    expect(limiter.check('k').allowed).toBe(true);
  });

  it('reset() forgets everything', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: WINDOW });
    limiter.check('k');
    limiter.reset();

    expect(limiter.check('k').allowed).toBe(true);
  });

  it('keeps its memory bounded: a flood of keys can not grow it without end', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: WINDOW });
    for (let i = 0; i < 25_000; i++) limiter.check(`key-${i}`);

    // The oldest keys were dropped: they are allowed again, the recent ones are still counted.
    expect(limiter.check('key-0').allowed).toBe(true);
    expect(limiter.check('key-24999').allowed).toBe(false);
  });

  it('does not look at every key for each new key when a flood of different keys fills the memory', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: WINDOW });
    // A sweep looks at every key with Array.prototype.every: count those calls (no timing, so the
    // test does not depend on how busy the computer is).
    const every = vi.spyOn(Array.prototype, 'every');
    try {
      for (let i = 0; i < 60_000; i++) {
        limiter.check(`flood-${i}`);
        // Stop at once if the limit is passed, so a regression fails in milliseconds, not minutes.
        if (every.mock.calls.length > 10_000) break;
      }
      // One sweep of at most 10 000 keys. Sweeping for each new key would be about 500 million calls.
      expect(every.mock.calls.length).toBeLessThanOrEqual(10_000);
    } finally {
      every.mockRestore();
    }
  });

  it('sweeps the keys that expired when the memory is full', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: WINDOW });
    for (let i = 0; i < 10_000; i++) limiter.check(`old-${i}`);
    vi.advanceTimersByTime(WINDOW + 1);

    limiter.check('new-key'); // memory is full: the expired keys are swept

    expect(limiter.check('old-9999').allowed).toBe(true);
    expect(limiter.check('new-key').allowed).toBe(false);
  });
});

describe('clientIp', () => {
  const request = (headers: Record<string, string>) =>
    new Request('http://localhost/api/x', { headers });

  it('takes the first address of x-forwarded-for', () => {
    expect(clientIp(request({ 'x-forwarded-for': '41.226.1.2, 10.0.0.1, 10.0.0.2' }))).toBe(
      '41.226.1.2',
    );
  });

  it('falls back to x-real-ip, then to "unknown"', () => {
    expect(clientIp(request({ 'x-real-ip': '41.226.9.9' }))).toBe('41.226.9.9');
    expect(clientIp(request({}))).toBe('unknown');
    expect(clientIp(request({ 'x-forwarded-for': '  ' }))).toBe('unknown');
  });
});
