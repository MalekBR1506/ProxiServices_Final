// A small cache in memory for the place search: the same words typed again (by anyone) do not call the
// search service again. It is per server instance (on Vercel each instance has its own), so it is a
// best effort that saves calls, not a promise. The oldest entry goes first when the cache is full.

export type TtlCache<T> = {
  get(key: string): T | undefined;
  set(key: string, value: T): void;
  clear(): void;
};

export function createTtlCache<T>(options: {
  ttlMs: number;
  maxEntries: number;
  now?: () => number;
}): TtlCache<T> {
  const { ttlMs, maxEntries, now = Date.now } = options;
  const entries = new Map<string, { value: T; expiresAt: number }>();
  return {
    get(key) {
      const entry = entries.get(key);
      if (entry === undefined) return undefined;
      if (entry.expiresAt <= now()) {
        entries.delete(key);
        return undefined;
      }
      return entry.value;
    },
    set(key, value) {
      entries.delete(key);
      while (entries.size >= maxEntries) {
        const oldest = entries.keys().next();
        if (oldest.done) break;
        entries.delete(oldest.value);
      }
      entries.set(key, { value, expiresAt: now() + ttlMs });
    },
    clear() {
      entries.clear();
    },
  };
}

// "  La   MARSA " and "la marsa" are the same search. With a position (where the person is looking) the
// answer is sorted by distance, so the position is part of the key: rounded to 2 decimals (about 1 km),
// like what is sent to the services.
export function searchKey(
  query: string,
  language: string,
  near?: Readonly<{ latitude: number; longitude: number }>,
): string {
  const words = `${language}|${query.trim().toLowerCase().replace(/\s+/g, ' ')}`;
  return near === undefined
    ? words
    : `${words}|${near.latitude.toFixed(2)}|${near.longitude.toFixed(2)}`;
}

// A point and a language. The point is rounded to 3 decimals (about 110 m): a pin moved a little asks
// the same question.
export function pointKey(latitude: number, longitude: number, language: string): string {
  return `point|${language}|${latitude.toFixed(3)}|${longitude.toFixed(3)}`;
}
