import { beforeEach, describe, expect, it, vi } from 'vitest';

import { POST } from '@/app/api/bookings/[id]/typing/route';
import { resetRateLimits } from '@/lib/rate-limit';

// The guard and the typing state are fakes: this file tests the rate limit of the route only (the
// rest of the route is tested in tests/integration/chat with a real database).
const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  pingTyping: vi.fn(),
}));

vi.mock('@/lib/auth', () => ({ requireRole: mocks.requireRole }));
vi.mock('@/lib/chat/typing', () => ({ pingTyping: mocks.pingTyping }));

const BOOKING_ID = 'c0000000000000000000000001';
const context = { params: Promise.resolve({ id: BOOKING_ID }) };
const ping = () =>
  POST(
    new Request(`http://localhost/api/bookings/${BOOKING_ID}/typing`, { method: 'POST' }),
    context,
  );

beforeEach(() => {
  resetRateLimits();
  mocks.requireRole.mockReset();
  mocks.pingTyping.mockReset();
  mocks.requireRole.mockResolvedValue({ user: { id: 'user-1', role: 'CLIENT' } });
  mocks.pingTyping.mockResolvedValue('ok');
});

describe('POST /api/bookings/{id}/typing: rate limit', () => {
  it('allows 60 signals a minute and then answers 429 with Retry-After', async () => {
    for (let i = 0; i < 60; i += 1) expect((await ping()).status).toBe(200);

    const refused = await ping();
    expect(refused.status).toBe(429);
    expect(Number(refused.headers.get('Retry-After'))).toBeGreaterThanOrEqual(1);
    expect((await refused.json()).error.code).toBe('RATE_LIMITED');
    // A refused signal does nothing.
    expect(mocks.pingTyping).toHaveBeenCalledTimes(60);
  });

  it('counts each user on their own', async () => {
    for (let i = 0; i < 60; i += 1) await ping();
    expect((await ping()).status).toBe(429);

    mocks.requireRole.mockResolvedValue({ user: { id: 'user-2', role: 'PROVIDER' } });
    expect((await ping()).status).toBe(200);
  });

  it('does not count a caller who is not logged in', async () => {
    mocks.requireRole.mockResolvedValue(
      Response.json({ error: { code: 'UNAUTHORIZED' } }, { status: 401 }),
    );
    for (let i = 0; i < 70; i += 1) expect((await ping()).status).toBe(401);
    expect(mocks.pingTyping).not.toHaveBeenCalled();
  });
});
