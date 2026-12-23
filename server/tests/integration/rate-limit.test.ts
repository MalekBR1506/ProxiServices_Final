import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { prisma } from '@/lib/prisma';
import { rateLimit, resetRateLimits } from '@/lib/rate-limit';

import { disconnectDb } from '../helpers/db';

// The shared rate limiter against the real test database (npm run test:integration): the counters are
// rows of rate_limit_hits, so two instances of the server (two copies of the module, each with its
// own Prisma client and its own memory) count together.

const OPTIONS = { limit: 3, windowMs: 60_000 };

beforeEach(async () => {
  await resetRateLimits();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-23T10:00:00Z'));
});

afterEach(() => {
  vi.useRealTimers();
});

afterAll(disconnectDb);

const rows = (key: string) => prisma.rateLimitHit.count({ where: { key } });

// A second instance of the server: its own copy of the limiter, with its own Prisma client.
async function anotherInstance() {
  vi.resetModules();
  const limiter = await import('@/lib/rate-limit');
  const client = await import('@/lib/prisma');
  return { rateLimit: limiter.rateLimit, close: () => client.prisma.$disconnect() };
}

describe('the shared rate limiter', () => {
  it('allows `limit` calls and refuses the next one with the seconds to wait', async () => {
    for (let call = 1; call <= 3; call += 1) {
      expect(await rateLimit('chat:a', OPTIONS), `call ${call}`).toEqual({ allowed: true });
    }

    expect(await rateLimit('chat:a', OPTIONS)).toEqual({ allowed: false, retryAfter: 60 });
  });

  it('does not count a refused call', async () => {
    for (let call = 0; call < 10; call += 1) await rateLimit('chat:a', OPTIONS);

    expect(await rows('chat:a')).toBe(3);
  });

  it('gives a place back when the oldest call leaves the window', async () => {
    await rateLimit('chat:a', OPTIONS);
    vi.advanceTimersByTime(10_500);
    await rateLimit('chat:a', OPTIONS);
    await rateLimit('chat:a', OPTIONS);

    expect(await rateLimit('chat:a', OPTIONS)).toEqual({ allowed: false, retryAfter: 50 });

    vi.advanceTimersByTime(49_600);
    expect(await rateLimit('chat:a', OPTIONS)).toEqual({ allowed: true });
  });

  it('counts each key on its own', async () => {
    for (let call = 0; call < 3; call += 1) await rateLimit('chat:a', OPTIONS);

    expect(await rateLimit('chat:a', OPTIONS)).toMatchObject({ allowed: false });
    expect(await rateLimit('chat:b', OPTIONS)).toEqual({ allowed: true });
  });

  it('is shared by two instances of the server', async () => {
    const second = await anotherInstance();
    try {
      expect(await rateLimit('chat:a', OPTIONS)).toEqual({ allowed: true });
      expect(await second.rateLimit('chat:a', OPTIONS)).toEqual({ allowed: true });
      expect(await rateLimit('chat:a', OPTIONS)).toEqual({ allowed: true });

      // Three calls in total, on both instances: the fourth is refused wherever it lands.
      expect(await second.rateLimit('chat:a', OPTIONS)).toMatchObject({ allowed: false });
      expect(await rateLimit('chat:a', OPTIONS)).toMatchObject({ allowed: false });
    } finally {
      await second.close();
    }
  });

  it('never allows more than `limit` calls when many arrive at the same moment', async () => {
    const second = await anotherInstance();
    try {
      const answers = await Promise.all(
        Array.from({ length: 12 }, (_, index) =>
          (index % 2 === 0 ? rateLimit : second.rateLimit)('chat:a', OPTIONS),
        ),
      );

      expect(answers.filter((answer) => answer.allowed).length).toBeLessThanOrEqual(3);
      expect(await rows('chat:a')).toBeLessThanOrEqual(3 + answers.length);
    } finally {
      await second.close();
    }
  });

  it('deletes the expired rows of a key as it goes', async () => {
    const old = new Date(Date.now() - 5 * 60_000);
    await prisma.rateLimitHit.createMany({
      data: Array.from({ length: 5 }, () => ({ key: 'chat:a', at: old })),
    });
    const big = { limit: 1000, windowMs: 60_000 };

    for (let call = 0; call < 20; call += 1) await rateLimit('chat:a', big);

    expect(await prisma.rateLimitHit.count({ where: { key: 'chat:a', at: { lt: old } } })).toBe(0);
    expect(await rows('chat:a')).toBe(20);
  });

  it('sweeps the rows of keys that nobody uses any more (older than 7 days)', async () => {
    const longAgo = new Date(Date.now() - 8 * 24 * 60 * 60_000);
    await prisma.rateLimitHit.create({ data: { key: 'chat:gone', at: longAgo } });
    const big = { limit: 1000, windowMs: 60_000 };

    for (let call = 0; call < 500; call += 1) await rateLimit('chat:b', big);

    expect(await rows('chat:gone')).toBe(0);
  });

  it('works with the longest window, and refuses a longer one', async () => {
    const week = { limit: 2, windowMs: 7 * 24 * 60 * 60_000 };
    await rateLimit('code:a', week);
    await rateLimit('code:a', week);

    expect(await rateLimit('code:a', week)).toMatchObject({ allowed: false });
    await expect(rateLimit('code:a', { ...week, windowMs: week.windowMs + 1 })).rejects.toThrow(
      RangeError,
    );
  });
});
