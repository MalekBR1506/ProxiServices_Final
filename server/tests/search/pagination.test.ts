import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/providers/route';
import { PAGE_SIZE } from '@/lib/search/sort';

import { createProvider, fakeFindMany, resetFixtures } from '../helpers/providers';

// GET /api/providers: the pages and the refused parameters. No database (findMany is a fake). The page
// size is fixed (PAGE_SIZE = 12): there is no `limit` parameter, and the answer has `items`, `page`,
// `total` and `hasMore` (no `limit`, no `totalPages`).
const findMany = vi.hoisted(() => vi.fn());
vi.mock('@/lib/prisma', () => ({ prisma: { providerProfile: { findMany } } }));

async function search(query: string) {
  const response = await GET(new Request(`http://localhost/api/providers${query}`));
  return { status: response.status, body: await response.json() };
}
const ids = (body: { items: { id: string }[] }) => body.items.map((item) => item.id);

// 30 providers, rated from 4.9 down to 2.0 (so the order by rating is the order of creation).
function thirty() {
  return Array.from({ length: 30 }, (_, index) =>
    createProvider({ id: `p${String(index + 1).padStart(2, '0')}`, rating: 4.9 - index * 0.1 }),
  );
}

beforeEach(() => {
  resetFixtures();
  findMany.mockReset().mockImplementation(fakeFindMany(thirty()));
});

describe('GET /api/providers: pages', () => {
  it('uses a fixed page size of 12', () => {
    expect(PAGE_SIZE).toBe(12);
  });

  it('answers page 1 when no page is sent: 12 items, the total and hasMore', async () => {
    const { status, body } = await search('');
    expect(status).toBe(200);
    expect(body.items).toHaveLength(12);
    expect(body).toMatchObject({ page: 1, total: 30, hasMore: true });
    expect(ids(body)[0]).toBe('p01');
    expect(ids(body)[11]).toBe('p12');
  });

  it('page 2 continues where page 1 stopped, with no overlap', async () => {
    const first = (await search('?page=1')).body;
    const second = (await search('?page=2')).body;
    expect(second.page).toBe(2);
    expect(ids(second)[0]).toBe('p13');
    expect(ids(first).filter((id) => ids(second).includes(id))).toEqual([]);
    expect(second.hasMore).toBe(true);
  });

  it('the last page has what is left and hasMore false', async () => {
    const { body } = await search('?page=3');
    expect(body.items).toHaveLength(6);
    expect(body).toMatchObject({ page: 3, total: 30, hasMore: false });
  });

  it('a page past the end is an empty list, not an error', async () => {
    const { status, body } = await search('?page=4');
    expect(status).toBe(200);
    expect(body).toMatchObject({ items: [], page: 4, total: 30, hasMore: false });
    const far = await search('?page=999');
    expect(far.status).toBe(200);
    expect(far.body.items).toEqual([]);
  });

  it('exactly one full page has no next page', async () => {
    findMany.mockImplementation(fakeFindMany(thirty().slice(0, 12)));
    const { body } = await search('');
    expect(body).toMatchObject({ total: 12, hasMore: false });
    expect(body.items).toHaveLength(12);
  });

  it('no result: an empty first page', async () => {
    findMany.mockImplementation(fakeFindMany([]));
    const { status, body } = await search('');
    expect(status).toBe(200);
    expect(body).toEqual({ items: [], page: 1, total: 0, hasMore: false });
  });

  it('keeps the same order from one call to the next', async () => {
    const one = await search('?page=2');
    const two = await search('?page=2');
    expect(ids(two.body)).toEqual(ids(one.body));
  });

  it('ignores a limit parameter: the page size can not be changed', async () => {
    const { status, body } = await search('?limit=5');
    expect(status).toBe(200);
    expect(body.items).toHaveLength(12);
    expect(body).not.toHaveProperty('limit');
  });
});

describe('GET /api/providers: invalid parameters answer 400 VALIDATION_ERROR', () => {
  const INVALID: [string, string, string][] = [
    ['a negative radius', 'lat=36.8&lng=10.1&radius=-5', 'radius'],
    ['a radius of 0', 'lat=36.8&lng=10.1&radius=0', 'radius'],
    ['a radius over 100 km', 'lat=36.8&lng=10.1&radius=101', 'radius'],
    ['a radius that is not a number', 'lat=36.8&lng=10.1&radius=far', 'radius'],
    ['an unknown sort', 'sort=cheapest', 'sort'],
    ['a sort in capitals', 'sort=RATING', 'sort'],
    ['page 0', 'page=0', 'page'],
    ['a negative page', 'page=-1', 'page'],
    ['a page that is not a number', 'page=abc', 'page'],
    ['a page with decimals', 'page=1.5', 'page'],
    ['an empty page', 'page=', 'page'],
    ['a latitude over 90', 'lat=91&lng=10', 'lat'],
    ['a longitude under -180', 'lat=36&lng=-181', 'lng'],
    ['a latitude that is not a number', 'lat=north&lng=10', 'lat'],
    ['an empty category', 'category=', 'category'],
    ['a category that is too long', `category=${'a'.repeat(65)}`, 'category'],
  ];

  it.each(INVALID)('refuses %s', async (_label, query, field) => {
    const { status, body } = await search(`?${query}`);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields).toHaveProperty(field);
    expect(findMany).not.toHaveBeenCalled();
  });

  const COMBINATIONS: [string, string, string][] = [
    ['lat without lng', 'lat=36.8', 'lng'],
    ['lng without lat', 'lng=10.1', 'lat'],
    ['a radius without a point', 'radius=5', 'radius'],
    ['sort=distance without a point', 'sort=distance', 'sort'],
  ];

  it.each(COMBINATIONS)('refuses %s', async (_label, query, field) => {
    const { status, body } = await search(`?${query}`);
    expect(status).toBe(400);
    expect(body.error.code).toBe('VALIDATION_ERROR');
    expect(body.error.fields).toHaveProperty(field);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('names every bad parameter at once', async () => {
    const { body } = await search('?page=0&sort=cheapest&lat=abc');
    expect(Object.keys(body.error.fields).sort()).toEqual(['lat', 'page', 'sort']);
  });

  it('accepts the edges: radius 0.1 and 100, page 1, the corners of the Tunisia box', async () => {
    for (const query of [
      'radius=0.1&lat=30.2&lng=7.5',
      'radius=100&lat=37.6&lng=11.65',
      'page=1',
    ]) {
      expect((await search(`?${query}`)).status).toBe(200);
    }
  });

  it('accepts a pole as a coordinate, then refuses it as outside Tunisia', async () => {
    const { status, body } = await search('?radius=100&lat=90&lng=-180');
    expect(status).toBe(400);
    expect(body.error.code).toBe('OUTSIDE_TUNISIA');
  });

  it('ignores an empty q and an unknown parameter', async () => {
    const { status, body } = await search('?q=%20%20&colour=red');
    expect(status).toBe(200);
    expect(body.total).toBe(30);
  });
});
