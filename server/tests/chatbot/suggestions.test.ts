import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MAX_SUGGESTIONS, suggestProviders } from '@/lib/chatbot/suggestions';

// The search is replaced: these tests are about what the chatbot does with its answer.
const search = vi.hoisted(() => ({ searchProviders: vi.fn() }));
vi.mock('@/lib/search/query', () => search);
// The availability helpers read the database: they are not used in these tests.
vi.mock('@/lib/prisma', () => ({ prisma: {} }));

function item(id: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    name: `Provider ${id}`,
    ratingAvg: 4.5,
    ratingCount: 12,
    services: [{ priceMin: null }, { priceMin: 80 }, { priceMin: 35 }],
    ...extra,
  };
}

beforeEach(() => {
  search.searchProviders.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('suggestProviders', () => {
  it('keeps the first 3 providers, in the order of the search', async () => {
    search.searchProviders.mockResolvedValue({
      items: [item('a'), item('b'), item('c'), item('d'), item('e')],
    });

    const result = await suggestProviders('plumbing');

    expect(MAX_SUGGESTIONS).toBe(3);
    expect(result.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('sends only the fields of a card: no e-mail, no phone, no bio', async () => {
    search.searchProviders.mockResolvedValue({
      items: [item('a', { email: 'a@b.tn', phone: '+21698765432', bio: 'x', distanceKm: 1.9 })],
    });

    const [first] = await suggestProviders('plumbing', { lat: 36.8, lng: 10.18 });

    expect(Object.keys(first).sort()).toEqual([
      'distanceKm',
      'freeAt',
      'id',
      'name',
      'priceMin',
      'rating',
      'reasons',
      'reviewCount',
    ]);
    expect(first).toEqual({
      id: 'a',
      name: 'Provider a',
      rating: 4.5,
      reviewCount: 12,
      distanceKm: 1.9,
      priceMin: 35,
      reasons: [],
      freeAt: null,
    });
  });

  it('searches the category, with the position only when there is one', async () => {
    search.searchProviders.mockResolvedValue({ items: [] });

    await suggestProviders('electricity');
    await suggestProviders('electricity', { lat: 36.8, lng: 10.18 });

    expect(search.searchProviders).toHaveBeenNthCalledWith(1, {
      category: 'electricity',
      sort: 'best',
    });
    expect(search.searchProviders).toHaveBeenNthCalledWith(2, {
      category: 'electricity',
      sort: 'best',
      lat: 36.8,
      lng: 10.18,
    });
  });

  it('gives a null distance without a position and a null price without any price', async () => {
    search.searchProviders.mockResolvedValue({
      items: [item('a', { services: [{ priceMin: null }] })],
    });

    const [first] = await suggestProviders('plumbing');

    expect(first.distanceKm).toBeNull();
    expect(first.priceMin).toBeNull();
  });

  it('gives [] when nothing is found', async () => {
    search.searchProviders.mockResolvedValue({ items: [] });
    expect(await suggestProviders('painting')).toEqual([]);
  });

  it('gives [] when the search fails, and logs only the kind of error, never its message', async () => {
    search.searchProviders.mockRejectedValue(new TypeError('secret message of the client'));

    expect(await suggestProviders('painting')).toEqual([]);

    const logged = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logged).toContain('TypeError');
    expect(logged).not.toContain('secret message');
  });
});
