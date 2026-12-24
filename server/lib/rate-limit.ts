// A small rate limiter, in memory, for any route (the chat today; login and password reset later).
//
// Sliding window: for each key it remembers the times of the calls of the last `windowMs`. A call is
// allowed while fewer than `limit` calls are inside the window; a refused call is not counted.
//
// In memory means: the counters are lost when the server restarts, and on a host that runs several
// instances (Vercel) each instance has its own counters, so the real limit can be higher. That is fine
// for now; a shared store (the database or Redis) would replace this file without changing its callers.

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

export function rateLimit(key: string, { limit, windowMs }: RateLimitOptions): RateLimitResult {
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
export function resetRateLimits(): void {
  calls.clear();
  sinceClean = 0;
}

// 429: the answer of a route that refused a call because of the limit, in the contract shape
// { error: { code: 'RATE_LIMITED', message } }, with `Retry-After` in seconds. Never cached.
export function rateLimited(retryAfter: number): Response {
  return Response.json(
    { error: { code: 'RATE_LIMITED', message: 'Too many requests. Try again later.' } },
    { status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(retryAfter) } },
  );
}
