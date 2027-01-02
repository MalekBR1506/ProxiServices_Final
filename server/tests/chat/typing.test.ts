import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  clearTyping,
  isOtherTyping,
  resetTyping,
  setTyping,
  TYPING_TTL_MS,
} from '@/lib/chat/typing';

// The signal itself needs no database (the route is tested in tests/integration/chat).
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

const NOW = 1_000_000;

beforeEach(resetTyping);

describe('the typing signal', () => {
  it('is seen by the other party only, in that booking only', () => {
    setTyping('booking-1', 'client', NOW);

    expect(isOtherTyping('booking-1', 'provider', NOW)).toBe(true);
    expect(isOtherTyping('booking-1', 'client', NOW)).toBe(false);
    expect(isOtherTyping('booking-2', 'provider', NOW)).toBe(false);
  });

  it('lasts 5 seconds, and a new ping starts them again', () => {
    setTyping('booking-1', 'client', NOW);
    expect(isOtherTyping('booking-1', 'provider', NOW + TYPING_TTL_MS - 1)).toBe(true);
    expect(isOtherTyping('booking-1', 'provider', NOW + TYPING_TTL_MS)).toBe(false);

    setTyping('booking-1', 'client', NOW + 3000);
    expect(isOtherTyping('booking-1', 'provider', NOW + 7999)).toBe(true);
  });

  it('stops when the message is sent', () => {
    setTyping('booking-1', 'client', NOW);
    clearTyping('booking-1', 'client');

    expect(isOtherTyping('booking-1', 'provider', NOW)).toBe(false);
  });
});
