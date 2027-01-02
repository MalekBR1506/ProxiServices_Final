import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/provider/earnings/route';

const mocks = vi.hoisted(() => ({ requireRole: vi.fn(), loadEarnings: vi.fn() }));
vi.mock('@/lib/auth', () => ({ requireRole: mocks.requireRole }));
vi.mock('@/lib/provider-earnings/load', () => ({ loadEarnings: mocks.loadEarnings }));

const earnings = {
  period: 'week',
  from: '2026-12-20T23:00:00.000Z',
  totals: { jobs: 2, pricedJobs: 2, totalMillimes: 70000, averageMillimes: 35000 },
  months: [],
};

const call = (query = '') => GET(new Request(`http://localhost/api/provider/earnings${query}`));

beforeEach(() => {
  mocks.requireRole.mockReset().mockResolvedValue({ user: { id: 'user-1', role: 'PROVIDER' } });
  mocks.loadEarnings.mockReset().mockResolvedValue(earnings);
});

describe('GET /api/provider/earnings', () => {
  it('is for a provider only', async () => {
    mocks.requireRole.mockResolvedValue(new Response('{}', { status: 403 }));

    expect((await call()).status).toBe(403);
    expect(mocks.requireRole).toHaveBeenCalledWith(expect.any(Request), 'PROVIDER');
    expect(mocks.loadEarnings).not.toHaveBeenCalled();
  });

  it('gives the totals of the period, flat, and never cached', async () => {
    const response = await call('?period=week');
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body).toEqual({
      period: 'week',
      from: '2026-12-20T23:00:00.000Z',
      jobs: 2,
      pricedJobs: 2,
      totalMillimes: 70000,
      averageMillimes: 35000,
      months: [],
    });
    expect(mocks.loadEarnings).toHaveBeenCalledWith('user-1', 'week');
  });

  it('answers for "all" without a period', async () => {
    await call();

    expect(mocks.loadEarnings).toHaveBeenCalledWith('user-1', 'all');
  });

  it.each(['year', 'DAY', '', '1'])(
    'refuses the period "%s" with 400 on fields.period',
    async (period) => {
      const response = await call(`?period=${period}`);

      expect(response.status).toBe(400);
      expect((await response.json()).error.fields.period).toBeDefined();
    },
  );

  it('answers 404 for an account with no profile', async () => {
    mocks.loadEarnings.mockResolvedValue(null);

    expect((await call()).status).toBe(404);
  });
});
