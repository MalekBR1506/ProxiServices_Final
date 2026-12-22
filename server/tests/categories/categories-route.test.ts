import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GET } from '@/app/api/categories/route';
import { listedWhere } from '@/lib/search/listed';

// No database: the Prisma module is replaced by a fake with one method, category.findMany.
const { findMany } = vi.hoisted(() => ({ findMany: vi.fn() }));
vi.mock('@/lib/prisma', () => ({ prisma: { category: { findMany } } }));

// What Prisma returns for the select of the route: public fields and the relation count.
const rows = [
  {
    id: 'cat-1',
    slug: 'electricity',
    nameFr: 'Électricité',
    nameAr: 'كهرباء',
    nameEn: 'Electricity',
    icon: 'flash',
    _count: { providers: 3 },
  },
  {
    id: 'cat-2',
    slug: 'locksmith',
    nameFr: 'Serrurerie',
    nameAr: 'حدادة وأقفال',
    nameEn: 'Locksmith',
    icon: 'key',
    _count: { providers: 0 },
  },
];

beforeEach(() => {
  findMany.mockReset();
  findMany.mockResolvedValue(rows);
});

describe('GET /api/categories', () => {
  it('answers 200 with { items } and the public cache header', async () => {
    const response = await GET();

    expect(response.status).toBe(200);
    expect(response.headers.get('Cache-Control')).toBe('public, s-maxage=3600');
    expect(Object.keys(await response.json())).toEqual(['items']);
  });

  it('gives each category its providerCount and nothing but the public fields', async () => {
    const { items } = await (await GET()).json();

    expect(items).toEqual([
      {
        id: 'cat-1',
        slug: 'electricity',
        nameFr: 'Électricité',
        nameAr: 'كهرباء',
        nameEn: 'Electricity',
        icon: 'flash',
        providerCount: 3,
      },
      {
        id: 'cat-2',
        slug: 'locksmith',
        nameFr: 'Serrurerie',
        nameAr: 'حدادة وأقفال',
        nameEn: 'Locksmith',
        icon: 'key',
        providerCount: 0,
      },
    ]);
    expect(items[0]).not.toHaveProperty('_count');
  });

  it('counts the providers the search lists: the same rule (approved, at least one service, not paused)', async () => {
    await GET();

    const { select, orderBy } = findMany.mock.calls[0][0];
    expect(select._count).toEqual({
      select: {
        providers: {
          where: {
            ...listedWhere,
            AND: [{ OR: [{ pausedUntil: null }, { pausedUntil: { lte: expect.any(Date) } }] }],
          },
        },
      },
    });
    expect(listedWhere).toEqual({ status: 'APPROVED', services: { some: {} } });
    expect(orderBy).toEqual({ nameFr: 'asc' });
  });

  it('selects only public columns (no provider data besides the count)', async () => {
    await GET();

    const { select } = findMany.mock.calls[0][0];
    expect(Object.keys(select).sort()).toEqual(
      ['_count', 'icon', 'id', 'nameAr', 'nameEn', 'nameFr', 'slug'].sort(),
    );
  });
});
