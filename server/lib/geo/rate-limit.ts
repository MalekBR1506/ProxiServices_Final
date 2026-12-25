// A fixed-window limit per key, in memory (per server instance, like the cache). Used by the place search
// so nobody can use the server as a free map service. The signature is `rateLimit(key, { limit,
// windowMs })` on purpose: when the shared limiter of the server is merged, this file is replaced by it.

type Window = { count: number; resetAt: number };
const windows = new Map<string, Window>();

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export function rateLimit(
  key: string,
  options: { limit: number; windowMs: number; now?: number },
): RateLimitResult {
  const { limit, windowMs, now = Date.now() } = options;
  const current = windows.get(key);
  if (current === undefined || current.resetAt <= now) {
    // Old windows leave with the next first request of any key, so the map does not grow for ever.
    if (windows.size > 5000) {
      for (const [other, window] of windows) if (window.resetAt <= now) windows.delete(other);
    }
    windows.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true };
  }
  if (current.count >= limit) {
    return { ok: false, retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)) };
  }
  current.count += 1;
  return { ok: true };
}

// For the tests.
export function resetRateLimits(): void {
  windows.clear();
}
