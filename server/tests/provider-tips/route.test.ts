import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/provider/tips/route';

// No database: the guard and the numbers are replaced, the route is checked for what it does with them.
const mocks = vi.hoisted(() => ({
  requireRole: vi.fn(),
  loadProviderNumbers: vi.fn(),
}));
vi.mock('@/lib/auth', () => ({ requireRole: mocks.requireRole }));
vi.mock('@/lib/provider-tips/load', () => ({ loadProviderNumbers: mocks.loadProviderNumbers }));

const numbers = {
  status: 'PENDING',
  bioLength: 10,
  hasLocation: false,
  categories: 0,
  services: 0,
  pricedServices: 0,
  ratingAvg: 0,
  ratingCount: 0,
  stalePending: 0,
  answered: 0,
  declined: 0,
  completed: 0,
};

const call = () => GET(new Request('http://localhost/api/provider/tips'));

beforeEach(() => {
  mocks.requireRole.mockReset().mockResolvedValue({ user: { id: 'user-1', role: 'PROVIDER' } });
  mocks.loadProviderNumbers.mockReset().mockResolvedValue(numbers);
});

describe('GET /api/provider/tips', () => {
  it('asks for a provider, and gives the guard answer to anybody else', async () => {
    mocks.requireRole.mockResolvedValue(new Response('{}', { status: 403 }));

    const response = await call();

    expect(mocks.requireRole).toHaveBeenCalledWith(expect.any(Request), 'PROVIDER');
    expect(response.status).toBe(403);
    expect(mocks.loadProviderNumbers).not.toHaveBeenCalled();
  });

  it('gives up to 3 tip codes and the checklist, never cached', async () => {
    const response = await call();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(body.tips).toEqual(['ADD_CATEGORY', 'ADD_SERVICE', 'COMPLETE_BIO']);
    expect(body.checklist.percent).toBe(0);
    expect(body.checklist.items.map((item: { code: string }) => item.code)).toEqual([
      'BIO',
      'CATEGORY',
      'SERVICE',
      'PRICE',
      'LOCATION',
      'APPROVED',
    ]);
  });

  it('finds the numbers from the user of the token, nothing from the request', async () => {
    await call();

    expect(mocks.loadProviderNumbers).toHaveBeenCalledWith('user-1');
  });

  it('answers 404 for an account with no provider profile', async () => {
    mocks.loadProviderNumbers.mockResolvedValue(null);

    const response = await call();

    expect(response.status).toBe(404);
    expect((await response.json()).error.code).toBe('NOT_FOUND');
  });
});
