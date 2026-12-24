import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rateLimit, resetRateLimits } from '@/lib/rate-limit';

// When the database can not be reached, the shared limiter uses the memory of the process instead of
// refusing everybody or letting everybody in.

const { create, findMany, deleteMany } = vi.hoisted(() => ({
  create: vi.fn(),
  findMany: vi.fn(),
  deleteMany: vi.fn(),
}));
vi.mock('@/lib/prisma', () => ({
  prisma: { rateLimitHit: { create, findMany, deleteMany, delete: vi.fn() } },
}));

const OPTIONS = { limit: 2, windowMs: 60_000 };
let errorLog: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  create.mockReset().mockRejectedValue(new Error('connection refused'));
  findMany.mockReset();
  deleteMany.mockReset().mockResolvedValue({ count: 0 });
  errorLog = vi.spyOn(console, 'error').mockImplementation(() => {});
  await resetRateLimits();
});

afterEach(() => {
  errorLog.mockRestore();
});

describe('rateLimit without a database', () => {
  it('keeps a limit in the memory of the process', async () => {
    expect(await rateLimit('a', OPTIONS)).toEqual({ allowed: true });
    expect(await rateLimit('a', OPTIONS)).toEqual({ allowed: true });
    expect(await rateLimit('a', OPTIONS)).toMatchObject({ allowed: false });
    expect(await rateLimit('b', OPTIONS)).toEqual({ allowed: true });
  });

  it('writes the database error once, not at each call', async () => {
    for (let call = 0; call < 5; call += 1) await rateLimit('a', OPTIONS);

    expect(errorLog).toHaveBeenCalledTimes(1);
  });
});
