import { describe, expect, it, vi } from 'vitest';

import { availableWhere, isPaused, PAUSED_UNTIL_BACK, pauseObject } from '@/lib/providers/pause';
import { MAX_PAUSE_DAYS, pauseSchema } from '@/lib/validation/pause';

// The rules of "Disponible / En pause" (lib/providers/pause.ts), without a database: these functions
// never query it, the module only imports the client.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

const NOW = new Date('2026-12-22T10:00:00.000Z');
const HOUR = 3_600_000;

describe('isPaused', () => {
  it('is false without a pause', () => {
    expect(isPaused(null, NOW)).toBe(false);
    expect(isPaused(undefined, NOW)).toBe(false);
  });

  it('is true until the end date, then false: the pause ends by itself', () => {
    expect(isPaused(new Date(NOW.getTime() + HOUR), NOW)).toBe(true);
    expect(isPaused(new Date(NOW.getTime() - HOUR), NOW)).toBe(false);
    expect(isPaused(NOW, NOW)).toBe(false);
  });

  it('is true for "until I come back"', () => {
    expect(isPaused(PAUSED_UNTIL_BACK, NOW)).toBe(true);
  });

  it('reads the column when a raw SQL query gives it as a string', () => {
    expect(isPaused('2026-12-23 10:00:00.000', NOW)).toBe(true);
    expect(isPaused('2026-12-21 10:00:00.000', NOW)).toBe(false);
    expect(isPaused('not a date', NOW)).toBe(false);
  });

  // The column holds UTC. A string without a time zone must not be read in the local time of the
  // server (Rania's laptop is in Tunis, UTC+1): the pause would end one hour early or late.
  it.each(['Africa/Tunis', 'America/New_York', 'UTC'])(
    'reads a string without a time zone as UTC, also when the server is in %s',
    (zone) => {
      const saved = process.env.TZ;
      process.env.TZ = zone;
      try {
        expect(isPaused('2026-12-22 10:30:00.000', NOW)).toBe(true);
        expect(isPaused('2026-12-22 09:30:00.000', NOW)).toBe(false);
        expect(isPaused('2026-12-22T10:30:00', NOW)).toBe(true);
        expect(isPaused('2026-12-22 10:00:00', NOW)).toBe(false);
      } finally {
        if (saved === undefined) delete process.env.TZ;
        else process.env.TZ = saved;
      }
    },
  );

  it('keeps the time zone of a string that has one', () => {
    expect(isPaused('2026-12-22T10:30:00.000Z', NOW)).toBe(true);
    expect(isPaused('2026-12-22T11:30:00.000+02:00', NOW)).toBe(false);
  });
});

describe('pauseObject', () => {
  it('gives the end date of a running pause', () => {
    const until = new Date('2026-12-25T00:00:00.000Z');
    expect(pauseObject(until, NOW)).toEqual({ paused: true, until: '2026-12-25T00:00:00.000Z' });
  });

  it('has no end date for "until I come back", never the 9999 date', () => {
    expect(pauseObject(PAUSED_UNTIL_BACK, NOW)).toEqual({ paused: true, until: null });
  });

  it('is "available" without a pause and after the end date', () => {
    expect(pauseObject(null, NOW)).toEqual({ paused: false, until: null });
    expect(pauseObject(new Date(NOW.getTime() - HOUR), NOW)).toEqual({
      paused: false,
      until: null,
    });
  });
});

describe('availableWhere', () => {
  it('keeps the providers with no pause or a pause that has ended', () => {
    expect(availableWhere(NOW)).toEqual({
      OR: [{ pausedUntil: null }, { pausedUntil: { lte: NOW } }],
    });
  });
});

describe('pauseSchema', () => {
  const parse = (body: unknown) => pauseSchema(NOW).safeParse(body);

  it('accepts an end date in the future, and no end date ("until I come back")', () => {
    expect(parse({ until: '2026-12-25T00:00:00.000Z' }).data?.until).toEqual(
      new Date('2026-12-25T00:00:00.000Z'),
    );
    expect(parse({ until: null }).data).toEqual({ until: null });
    expect(parse({}).data).toEqual({});
  });

  it('refuses a date in the past, a date too far and a text that is not a date', () => {
    expect(parse({ until: '2026-12-21T00:00:00.000Z' }).success).toBe(false);
    const tooFar = new Date(NOW.getTime() + (MAX_PAUSE_DAYS + 1) * 24 * HOUR).toISOString();
    expect(parse({ until: tooFar }).success).toBe(false);
    expect(parse({ until: 'demain' }).success).toBe(false);
    expect(parse({ until: 3 }).success).toBe(false);
  });
});
