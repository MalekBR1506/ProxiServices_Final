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

// Second limiter (password reset, email verification, change password): one limiter object per rule,
// with check(key) and reset(), and a cap on the keys kept in memory. Same in-memory limits as above:
// the counters are not shared between server instances, so the database also enforces what must hold
// everywhere (the attempts of a code, see lib/auth/reset-password.ts).

export type LimiterResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

// The most keys kept in memory. When it is reached, the oldest key is dropped for each new one. The
// expired keys are swept out too, but at most once a minute: sweeping looks at every key, so doing it
// for each new key would let a flood of different emails keep the server busy.
const MAX_KEYS = 10_000;
const SWEEP_EVERY_MS = 60 * 1000;

export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, number[]>();
  let lastSweep = 0;

  function makeRoom(now: number) {
    if (now - lastSweep >= SWEEP_EVERY_MS) {
      lastSweep = now;
      for (const [key, times] of hits) {
        if (times.every((time) => now - time >= windowMs)) hits.delete(key);
      }
    }
    // The first key of a Map is the oldest one that was inserted.
    while (hits.size >= MAX_KEYS) {
      const oldest = hits.keys().next().value;
      if (oldest === undefined) break;
      hits.delete(oldest);
    }
  }

  return {
    // Counts one use of `key`, or refuses it. A refused call is not counted: waiting is enough.
    check(key: string): LimiterResult {
      const now = Date.now();
      const recent = (hits.get(key) ?? []).filter((time) => now - time < windowMs);

      if (recent.length >= limit) {
        hits.set(key, recent);
        return {
          allowed: false,
          retryAfterSeconds: Math.ceil((recent[0] + windowMs - now) / 1000),
        };
      }

      if (!hits.has(key) && hits.size >= MAX_KEYS) makeRoom(now);
      hits.delete(key); // re-inserted last, so the oldest key is the first one in the map
      hits.set(key, [...recent, now]);
      return { allowed: true };
    },
    reset() {
      hits.clear();
      lastSweep = 0;
    },
  };
}

// The address of the caller. Behind Vercel (or any proxy that sets it), the first value of
// x-forwarded-for is the client. Without a proxy (a laptop in development) there is none: everybody
// shares the key "unknown".
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || request.headers.get('x-real-ip')?.trim() || 'unknown';
}
