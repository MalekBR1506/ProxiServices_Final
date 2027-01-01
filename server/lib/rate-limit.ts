// A small sliding-window limiter: a key (an email, an IP address...) can be used `limit` times in any
// window of `windowMs`.
//
// The counters are in the memory of the server process. That is enough to stop one person from
// hammering a route, but it is NOT shared: on a host that runs several instances of the server (Vercel),
// each instance counts for itself, so the real limit is higher. Anything that must hold everywhere is
// also enforced in the database (the attempts of a code, see lib/auth/reset-password.ts). Restarting the
// server resets the counters.

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterSeconds: number };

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
    check(key: string): RateLimitResult {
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
