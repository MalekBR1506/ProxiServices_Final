// The rate limiter in the memory of one server process. It is the fallback of lib/rate-limit.ts (the
// shared limiter, in the database) when the database can not be reached, and what the unit tests of
// the algorithm use.
//
// Sliding window: for each key it remembers the times of the calls of the last `windowMs`. A call is
// allowed while fewer than `limit` calls are inside the window; a refused call is not counted.
//
// The counters are lost when the server restarts, and on a host that runs several instances (Vercel)
// each instance has its own counters, so the real limit can be higher.

export type RateLimitOptions = {
  // How many calls are allowed in the window.
  limit: number;
  // The length of the window, in milliseconds.
  windowMs: number;
};

export type RateLimitResult =
  | { allowed: true }
  // Seconds to wait before the next call can be allowed (at least 1), for the `Retry-After` header.
  | { allowed: false; retryAfter: number };

// key -> the times (ms) of the calls inside the window, oldest first. The key says who and what, for
// example `chat:<userId>`: two keys never share a counter.
const calls = new Map<string, number[]>();

// Keys with no call left in their window are removed now and then, so the map does not grow for ever.
const CLEAN_EVERY = 1000;
let sinceClean = 0;

function clean(now: number, windowMs: number): void {
  for (const [key, times] of calls) {
    if (times.length === 0 || now - times[times.length - 1] >= windowMs) calls.delete(key);
  }
}

export function memoryRateLimit(
  key: string,
  { limit, windowMs }: RateLimitOptions,
): RateLimitResult {
  const now = Date.now();

  sinceClean += 1;
  if (sinceClean >= CLEAN_EVERY) {
    sinceClean = 0;
    clean(now, windowMs);
  }

  const inWindow = (calls.get(key) ?? []).filter((time) => now - time < windowMs);
  if (inWindow.length >= limit) {
    calls.set(key, inWindow);
    // The window frees a place when its oldest call gets out of it.
    const retryAfter = Math.max(1, Math.ceil((inWindow[0] + windowMs - now) / 1000));
    return { allowed: false, retryAfter };
  }

  inWindow.push(now);
  calls.set(key, inWindow);
  return { allowed: true };
}

// For tests: forget every counter.
export function resetMemoryRateLimits(): void {
  calls.clear();
  sinceClean = 0;
}
