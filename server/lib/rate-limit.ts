import { prisma } from './prisma';
import {
  memoryRateLimit,
  resetMemoryRateLimits,
  type RateLimitOptions,
  type RateLimitResult,
} from './rate-limit-memory';

// The rate limiter of the routes (the chat today; login and password reset later), shared by all the
// instances of the server: the counters are in the table `rate_limit_hits`, so the limit holds on
// Vercel, where each request can land on another instance, and survives a restart.
//
// Sliding window, like before: a call is allowed while fewer than `limit` calls are inside the last
// `windowMs`, and a refused call is not counted. The callers did not change, except that the answer
// now comes as a promise: `const limited = await rateLimit(key, options)`.
//
// How a call is decided (it stays right when two instances call at the same moment): the call writes
// its hit first, then reads the first `limit` hits of the window in time order. It is allowed when its
// own hit is among them. A refused call deletes its hit. Two calls at the same moment can therefore
// both be refused when only one place is left, but never both allowed.
//
// If the database can not be reached, the limiter of the memory of this process is used instead
// (lib/rate-limit-memory.ts): the limit is then per instance, but the route keeps working and keeps a
// limit.

export type { RateLimitOptions, RateLimitResult } from './rate-limit-memory';

// Every CLEAN_KEY_EVERY calls of this process, the expired hits of the key are deleted; every
// SWEEP_EVERY calls, every hit older than the longest window allowed is (the keys that nobody uses
// any more).
const CLEAN_KEY_EVERY = 20;
const SWEEP_EVERY = 500;
// The longest window a route can ask for: a hit is never deleted by the sweep before it. A longer one
// is a mistake in the code of the route, not something to handle.
export const MAX_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
let sinceCleanKey = 0;
let sinceSweep = 0;

// The database error is written at most once a minute, so an outage does not fill the logs.
const LOG_EVERY_MS = 60 * 1000;
let lastLog = 0;

function logFailure(error: unknown, now: number): void {
  if (now - lastLog < LOG_EVERY_MS) return;
  lastLog = now;
  console.error('Rate limit: database not available, using the memory of this instance.', error);
}

async function cleanUp(key: string, since: Date, now: number): Promise<void> {
  sinceCleanKey += 1;
  sinceSweep += 1;
  try {
    if (sinceCleanKey >= CLEAN_KEY_EVERY) {
      sinceCleanKey = 0;
      await prisma.rateLimitHit.deleteMany({ where: { key, at: { lte: since } } });
    }
    if (sinceSweep >= SWEEP_EVERY) {
      sinceSweep = 0;
      await prisma.rateLimitHit.deleteMany({
        where: { at: { lt: new Date(now - MAX_WINDOW_MS) } },
      });
    }
  } catch {
    // Cleaning is only housekeeping: the next call tries again.
  }
}

async function databaseRateLimit(
  key: string,
  { limit, windowMs }: RateLimitOptions,
): Promise<RateLimitResult> {
  const now = Date.now();
  const since = new Date(now - windowMs);

  const mine = await prisma.rateLimitHit.create({
    data: { key, at: new Date(now) },
    select: { id: true },
  });
  const places = await prisma.rateLimitHit.findMany({
    where: { key, at: { gt: since } },
    orderBy: [{ at: 'asc' }, { id: 'asc' }],
    take: limit,
    select: { id: true, at: true },
  });

  await cleanUp(key, since, now);

  if (places.some((hit) => hit.id === mine.id)) return { allowed: true };

  await prisma.rateLimitHit.delete({ where: { id: mine.id } }).catch(() => undefined);
  // The window frees a place when its oldest call gets out of it.
  const oldest = places[0]?.at.getTime() ?? now;
  return { allowed: false, retryAfter: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
}

export async function rateLimit(key: string, options: RateLimitOptions): Promise<RateLimitResult> {
  if (options.windowMs > MAX_WINDOW_MS) {
    throw new RangeError('The window of a rate limit can not be longer than 7 days.');
  }
  try {
    return await databaseRateLimit(key, options);
  } catch (error) {
    logFailure(error, Date.now());
    return memoryRateLimit(key, options);
  }
}

// For tests: forget every counter, in the memory and in the database.
export async function resetRateLimits(): Promise<void> {
  resetMemoryRateLimits();
  sinceCleanKey = 0;
  sinceSweep = 0;
  lastLog = 0;
  try {
    await prisma.rateLimitHit.deleteMany();
  } catch {
    // No database (a unit test with a fake Prisma): the memory is enough.
  }
}

// 429: the answer of a route that refused a call because of the limit, in the contract shape
// { error: { code: 'RATE_LIMITED', message } }, with `Retry-After` in seconds. Never cached.
export function rateLimited(retryAfter: number): Response {
  return Response.json(
    { error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' } },
    { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retryAfter) } },
  );
}
